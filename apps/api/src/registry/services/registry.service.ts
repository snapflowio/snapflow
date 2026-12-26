/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { ecrRoleOf } from '@snapflow/schemas/registry/utils/ecr-role.util';
import {
	normalizeRegistryHost,
	normalizeRegistryUrl,
	registryOrigin,
} from '@snapflow/schemas/registry/utils/registry-url.util';
import { REGISTRY_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { MAXIMUM_ORGANIZATION_REGISTRIES } from '../constants/registry-persistence.constants';
import type { TestRegistryDto, UpdateRegistryDto } from '../dto/registry.dto';
import { Registry } from '../entities/registry.entity';
import { RegistryErrorCode } from '../enums/registry-error-code.enum';
import { RegistryType } from '../enums/registry-type.enum';
import { RegistryNotFoundException } from '../exceptions/registry-not-found.exception';
import type { CreateRegistryInput } from '../types/registry.types';
import { EcrCredentialsService } from './access/ecr-credentials.service';
import { RegistryLoginService } from './access/registry-login.service';
import { RegistryPasswordCipher } from './access/registry-password-cipher.service';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

function normalizedUrl(registryType: RegistryType, registryUrl: string) {
	return registryType === RegistryType.CLOUD
		? normalizeRegistryHost(registryUrl)
		: normalizeRegistryUrl(registryUrl);
}

@Injectable()
export class RegistryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly ecrCredentials: EcrCredentialsService,
		private readonly snapshotManager: SnapshotManagerRegistryService,
		private readonly passwords: RegistryPasswordCipher,
		private readonly logins: RegistryLoginService
	) {}

	async verified(
		input: CreateRegistryInput,
		organizationId: string
	): Promise<Registry> {
		const registry = this.draft(input, organizationId);
		this.passwords.seal(registry, input.password);
		await this.ecrCredentials.assertCustomerRole(registry);
		await this.verifyLogin(registry);
		return registry;
	}

	async create(
		registry: Registry,
		organizationId: string,
		manager: EntityManager
	): Promise<Registry> {
		await this.assertOrganizationCapacity(manager, organizationId);
		manager.persist(registry);
		await manager.flush();
		return registry;
	}

	async test(input: TestRegistryDto, organizationId: string): Promise<void> {
		const registry = this.draft(
			{ ...input, registryName: input.registryName ?? '' },
			organizationId
		);
		registry.password = input.password;
		await this.ecrCredentials.assertCustomerRole(registry);
		await this.logins.verify(registry);
	}

	async testStored(registryId: string): Promise<void> {
		await this.logins.verify(await this.requireRegistry(registryId));
	}

	list(organizationId: string): Promise<Registry[]> {
		return this.entityManager.find(
			Registry,
			{ organizationId, registryType: RegistryType.CLOUD },
			{ orderBy: { createdAt: 'ASC', id: 'ASC' } }
		);
	}

	findPlatformRegistries(): Promise<Registry[]> {
		return this.entityManager.find(
			Registry,
			{ organizationId: null },
			{ orderBy: { registryType: 'ASC', createdAt: 'ASC' } }
		);
	}

	async createPlatformRegistry(
		input: Omit<CreateRegistryInput, 'registryType'>,
		manager: EntityManager
	): Promise<Registry> {
		const registry = this.draft(
			{ ...input, registryType: RegistryType.INTERNAL },
			null
		);
		this.passwords.seal(registry, input.password);
		manager.persist(registry);
		await manager.flush();
		return registry;
	}

	async assertPlatformRegistry(registryId: string): Promise<void> {
		const registry = isValidUuid(registryId)
			? await this.entityManager.findOne(
					Registry,
					{ id: registryId, organizationId: null },
					{ fields: ['id'] }
				)
			: null;
		if (!registry) throw new RegistryNotFoundException(registryId);
	}

	async findOne(registryId: string): Promise<Registry | null> {
		return (
			this.snapshotManager.findById(registryId) ??
			(await this.findStored(registryId))
		);
	}

	async findOneOrFail(registryId: string): Promise<Registry> {
		const registry = await this.findOne(registryId);
		if (!registry) throw new RegistryNotFoundException(registryId);
		return registry;
	}

	async update(
		registryId: string,
		input: UpdateRegistryDto
	): Promise<Registry> {
		const registry = await this.requireRegistry(registryId);
		const registryUrl =
			input.registryUrl === undefined
				? registry.registryUrl
				: normalizedUrl(registry.registryType, input.registryUrl);
		const username = input.username ?? registry.username;
		const usesRole =
			registry.organizationId !== null &&
			ecrRoleOf({ registryUrl, username }) !== null;
		if (usesRole) {
			await this.ecrCredentials.assertCustomerRole({ registryUrl, username });
		} else {
			this.assertPasswordKept(registry, registryUrl, input.password);
		}
		registry.registryName = input.registryName ?? registry.registryName;
		registry.registryUrl = registryUrl;
		registry.username = username;
		if (input.imagePrefix !== undefined) {
			registry.imagePrefix = input.imagePrefix || null;
		}
		if (usesRole) this.passwords.seal(registry, '');
		else if (input.password) this.passwords.seal(registry, input.password);
		await this.verifyLogin(registry);
		await this.entityManager.flush();
		return registry;
	}

	async remove(registryId: string): Promise<void> {
		const registry = await this.requireRegistry(registryId);
		this.entityManager.remove(registry);
		await this.entityManager.flush();
	}

	private draft(
		input: CreateRegistryInput,
		organizationId: string | null
	): Registry {
		const registry = new Registry();
		registry.id = randomUUID();
		registry.registryName = input.registryName;
		registry.registryUrl = normalizedUrl(input.registryType, input.registryUrl);
		registry.username = input.username;
		registry.imagePrefix = input.imagePrefix || null;
		registry.organizationId = organizationId;
		registry.registryType = input.registryType;
		return registry;
	}

	private async verifyLogin(registry: Registry): Promise<void> {
		if (registry.registryType === RegistryType.CLOUD) {
			await this.logins.verify(registry);
		}
	}

	private assertPasswordKept(
		registry: Registry,
		registryUrl: string,
		password: string | undefined
	): void {
		const origin = registryOrigin(registryUrl);
		if (
			!password &&
			(origin === null || origin !== registryOrigin(registry.registryUrl))
		) {
			throw new BadRequestException(
				apiError(
					RegistryErrorCode.PASSWORD_REQUIRED,
					'Enter the registry password again when you change its URL.'
				)
			);
		}
	}

	private async requireRegistry(registryId: string): Promise<Registry> {
		const registry = await this.findStored(registryId);
		if (!registry) throw new RegistryNotFoundException(registryId);
		return registry;
	}

	private async findStored(registryId: string): Promise<Registry | null> {
		return isValidUuid(registryId)
			? this.entityManager.findOne(Registry, { id: registryId })
			: null;
	}

	private async assertOrganizationCapacity(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			organizationId,
			REGISTRY_CREATION_LOCK_NAMESPACE
		);
		const registryCount = await manager.count(Registry, { organizationId });
		if (registryCount >= MAXIMUM_ORGANIZATION_REGISTRIES) {
			throw new BadRequestException(
				apiError(
					RegistryErrorCode.LIMIT_REACHED,
					'The organization has reached its maximum number of registries. Delete a registry you no longer use, then try again.'
				)
			);
		}
	}
}

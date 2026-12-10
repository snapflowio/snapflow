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
import {
	normalizeRegistryUrl,
	registryOrigin,
} from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import { DOCKER_REGISTRY_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { MAXIMUM_ORGANIZATION_REGISTRIES } from '../constants/docker-registry-persistence.constants';
import type { UpdateDockerRegistryDto } from '../dto/update-docker-registry.dto';
import { DockerRegistry } from '../entities/docker-registry.entity';
import { DockerRegistryErrorCode } from '../enums/docker-registry-error-code.enum';
import { RegistryType } from '../enums/registry-type.enum';
import { DockerRegistryNotFoundException } from '../exceptions/docker-registry-not-found.exception';
import type { CreateDockerRegistryInput } from '../types/docker-registry.types';
import { EcrCredentialsService } from './access/ecr-credentials.service';
import { RegistryPasswordCipher } from './access/registry-password-cipher.service';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

@Injectable()
export class DockerRegistryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly ecrCredentials: EcrCredentialsService,
		private readonly snapshotManager: SnapshotManagerRegistryService,
		private readonly passwords: RegistryPasswordCipher
	) {}

	async create(
		createDto: CreateDockerRegistryInput,
		organizationId: string | null,
		manager: EntityManager
	): Promise<DockerRegistry> {
		if (organizationId) {
			await this.ecrCredentials.assertCustomerRole(createDto);
			await this.assertOrganizationCapacity(manager, organizationId);
		}
		const registry = new DockerRegistry();
		registry.id = randomUUID();
		registry.name = createDto.name;
		registry.url = normalizeRegistryUrl(createDto.url);
		registry.username = createDto.username;
		registry.project = createDto.project ?? '';
		registry.organizationId = organizationId;
		registry.registryType = createDto.registryType;
		this.passwords.seal(registry, createDto.password);
		manager.persist(registry);
		await manager.flush();
		return registry;
	}

	async findPage(
		organizationId: string,
		registryType: RegistryType,
		limit: number,
		cursor?: string
	): Promise<CursorPage<DockerRegistry>> {
		return findCursorPage(this.entityManager, DockerRegistry, {
			where: { organizationId, registryType },
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
	}

	async findPlatformRegistries(): Promise<DockerRegistry[]> {
		return this.entityManager.find(
			DockerRegistry,
			{ organizationId: null },
			{ orderBy: { registryType: 'ASC', createdAt: 'ASC' } }
		);
	}

	async createPlatformRegistry(
		createDto: Omit<CreateDockerRegistryInput, 'registryType'>,
		manager: EntityManager
	): Promise<DockerRegistry> {
		return this.create(
			{ ...createDto, registryType: RegistryType.INTERNAL },
			null,
			manager
		);
	}

	async assertPlatformRegistry(registryId: string): Promise<void> {
		const registry = isValidUuid(registryId)
			? await this.entityManager.findOne(
					DockerRegistry,
					{ id: registryId, organizationId: null },
					{ fields: ['id'] }
				)
			: null;
		if (!registry) throw this.registryNotFound(registryId);
	}

	async findOne(registryId: string): Promise<DockerRegistry | null> {
		return (
			this.snapshotManager.findById(registryId) ??
			(await this.findStored(registryId))
		);
	}

	async findOneOrFail(registryId: string): Promise<DockerRegistry> {
		const registry = await this.findOne(registryId);
		if (!registry) throw this.registryNotFound(registryId);
		return registry;
	}

	async update(
		registryId: string,
		updateDto: UpdateDockerRegistryDto
	): Promise<DockerRegistry> {
		const registry = await this.requireRegistry(registryId);
		if (registry.organizationId) {
			await this.ecrCredentials.assertCustomerRole(updateDto);
		}

		const url = normalizeRegistryUrl(updateDto.url);
		const origin = registryOrigin(url);
		if (
			!updateDto.password &&
			(origin === null || origin !== registryOrigin(registry.url))
		) {
			throw new BadRequestException(
				apiError(
					DockerRegistryErrorCode.PASSWORD_REQUIRED,
					'Enter the registry password again when you change its URL.'
				)
			);
		}

		registry.name = updateDto.name;
		registry.url = url;
		registry.username = updateDto.username;
		if (updateDto.password) {
			this.passwords.seal(registry, updateDto.password);
		}
		if (updateDto.project !== undefined) {
			registry.project = updateDto.project;
		}

		await this.entityManager.flush();
		return registry;
	}

	async remove(registryId: string): Promise<void> {
		const registry = await this.requireRegistry(registryId);
		this.entityManager.remove(registry);
		await this.entityManager.flush();
	}

	private async requireRegistry(registryId: string): Promise<DockerRegistry> {
		const registry = await this.findStored(registryId);
		if (!registry) {
			throw this.registryNotFound(registryId);
		}
		return registry;
	}

	private async findStored(registryId: string): Promise<DockerRegistry | null> {
		return isValidUuid(registryId)
			? this.entityManager.findOne(DockerRegistry, { id: registryId })
			: null;
	}

	private async assertOrganizationCapacity(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			organizationId,
			DOCKER_REGISTRY_CREATION_LOCK_NAMESPACE
		);
		const registryCount = await manager.count(DockerRegistry, {
			organizationId,
		});
		if (registryCount >= MAXIMUM_ORGANIZATION_REGISTRIES) {
			throw new BadRequestException(
				apiError(
					DockerRegistryErrorCode.LIMIT_REACHED,
					'The organization has reached its maximum number of registries. Delete a registry you no longer use, then try again.'
				)
			);
		}
	}

	private registryNotFound(
		registryId: string
	): DockerRegistryNotFoundException {
		return new DockerRegistryNotFoundException(registryId);
	}
}

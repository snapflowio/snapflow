/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ecrRoleOf } from '@snapflow/schemas/registry/utils/ecr-role.util';
import type { Registry as JobRegistry } from '../../../machine/dto/contract/registry.dto';
import { RegistrySubjectKind } from '../../constants/registry-token.constants';
import type { Registry } from '../../entities/registry.entity';
import {
	machineRegistry,
	type RegistryCredentials,
} from '../../utils/machine-registry.util';
import {
	type RegistryAccess,
	registrySubject,
} from '../../utils/registry-token-scope.util';
import { RegistryService } from '../registry.service';
import { SnapshotManagerRegistryService } from '../snapshot-manager-registry.service';
import { EcrCredentialsService } from './ecr-credentials.service';
import { RegistryTokenService } from './registry-token.service';

type RegistryResolver = (registryId: string) => Promise<Registry | null>;

@Injectable()
export class MachineRegistryCredentialService {
	private readonly resolvers: RegistryResolver[] = [];

	constructor(
		private readonly registries: RegistryService,
		private readonly snapshotManager: SnapshotManagerRegistryService,
		private readonly ecrCredentials: EcrCredentialsService,
		private readonly tokens: RegistryTokenService
	) {}

	addResolver(resolver: RegistryResolver): void {
		this.resolvers.push(resolver);
	}

	async find(registryId: string): Promise<Registry | null> {
		const stored = await this.registries.findOne(registryId);
		if (stored) return stored;
		for (const resolve of this.resolvers) {
			const registry = await resolve(registryId);
			if (registry) return registry;
		}
		return null;
	}

	reference(registry: Registry): {
		credentials: RegistryCredentials;
		registryId: string | null;
	} {
		if (
			!this.snapshotManager.manages(registry) &&
			!registry.password &&
			!ecrRoleOf(registry)
		) {
			return { credentials: registry, registryId: null };
		}
		return {
			credentials: { ...registry, username: '', password: '' },
			registryId: registry.id,
		};
	}

	async authorize(
		machineId: string,
		registry: JobRegistry,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<JobRegistry> {
		if (registryId === undefined) {
			throw new Error(
				`The job has no registry source for ${registry.url}, so its credentials cannot be issued`
			);
		}
		if (registryId === null) return registry;
		const credentials = await this.issue(
			machineId,
			registryId,
			access,
			ttlSeconds
		);
		if (!credentials) {
			throw new Error(
				`Registry ${registryId} no longer exists, so its job credentials cannot be issued`
			);
		}
		return machineRegistry({
			registryUrl: registry.url,
			imagePrefix: registry.project ?? null,
			username: credentials.username,
			password: credentials.password,
		});
	}

	async issue(
		machineId: string,
		registryId: string,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry | null> {
		const registry = await this.find(registryId);
		if (!registry) return null;
		return this.tokens.authorize(
			await this.ecrCredentials.resolveRegistryCredentials(registry),
			{
				subject: registrySubject(RegistrySubjectKind.MACHINE, machineId),
				access,
				ttlSeconds,
			}
		);
	}
}

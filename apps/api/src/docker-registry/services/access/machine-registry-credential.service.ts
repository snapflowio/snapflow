/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { Registry } from '../../../machine/dto/contract/registry.dto';
import { RegistrySubjectKind } from '../../constants/registry-token.constants';
import type { DockerRegistry } from '../../entities/docker-registry.entity';
import { ecrRoleOf } from '../../utils/ecr-role.util';
import {
	machineRegistry,
	type RegistryCredentials,
} from '../../utils/machine-registry.util';
import {
	type RegistryAccess,
	registrySubject,
} from '../../utils/registry-token-scope.util';
import { DockerRegistryService } from '../docker-registry.service';
import { SnapshotManagerRegistryService } from '../snapshot-manager-registry.service';
import { EcrCredentialsService } from './ecr-credentials.service';
import { RegistryTokenService } from './registry-token.service';

@Injectable()
export class MachineRegistryCredentialService {
	constructor(
		private readonly registries: DockerRegistryService,
		private readonly snapshotManager: SnapshotManagerRegistryService,
		private readonly ecrCredentials: EcrCredentialsService,
		private readonly tokens: RegistryTokenService
	) {}

	reference(registry: DockerRegistry): {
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
		registry: Registry,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry> {
		if (registryId === undefined) {
			throw new Error(
				`The job has no registry source for ${registry.url}, so its credentials cannot be issued`
			);
		}
		if (registryId === null) return registry;
		const stored = await this.registries.findOne(registryId);
		if (!stored) {
			throw new Error(
				`Registry ${registryId} no longer exists, so its job credentials cannot be issued`
			);
		}
		const credentials = await this.tokens.authorize(
			await this.ecrCredentials.resolveRegistryCredentials(stored),
			{
				subject: registrySubject(RegistrySubjectKind.MACHINE, machineId),
				access,
				ttlSeconds,
			}
		);
		return machineRegistry({
			url: registry.url,
			project: registry.project ?? '',
			username: credentials.username,
			password: credentials.password,
		});
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { Registry } from '@snapflow/machine-proto';
import { RegistrySubjectKind } from '../../constants/registry-token.constants';
import type { DockerRegistry } from '../../entities/docker-registry.entity';
import { registryEndpoint } from '../../utils/docker-registry-url.util';
import {
	type RegistryCredentials,
	registryMessage,
} from '../../utils/registry-message.util';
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
		if (!this.snapshotManager.manages(registry) && !registry.password) {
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
		const sourceId =
			registryId === undefined ? this.legacySourceId(registry) : registryId;
		if (!sourceId) return registry;
		const stored = await this.registries.findOne(sourceId);
		if (!stored) {
			throw new Error(
				`Registry ${sourceId} no longer exists, so its job credentials cannot be issued`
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
		return registryMessage({
			url: registry.url,
			project: registry.project ?? '',
			username: credentials.username,
			password: credentials.password,
		});
	}

	private legacySourceId(registry: Registry): string | null {
		return registryEndpoint(registry.url) === this.snapshotManager.registryUrl
			? this.snapshotManager.internal().id
			: null;
	}
}

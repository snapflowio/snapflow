/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import type { Registry } from '../../../machine/dto/contract/registry.dto';
import {
	PULL_ACTIONS,
	PUSH_ACTIONS,
	REGISTRY_REPOSITORY,
	REGISTRY_TOKEN,
} from '../../../registry/constants/registry-token.constants';
import { MachineRegistryCredentialService } from '../../../registry/services/access/machine-registry-credential.service';
import { registryRepositoryPrefix } from '../../../registry/utils/registry-prefix.util';
import {
	namespaceAccess,
	type RegistryAccess,
	repositoryAccess,
} from '../../../registry/utils/registry-token-scope.util';
import type { Job } from '../../entities/job.entity';
import type { JobRegistrySources } from '../../schemas/job-registry-sources.schema';
import type { StoredJobMember } from '../../types/stored-job-payload.types';
import { rejectTransient } from '../../utils/transient-error.util';

function pushAccess(registry: Registry, image: string): RegistryAccess {
	const prefix = registryRepositoryPrefix({
		registryUrl: registry.url,
		imagePrefix: registry.project ?? null,
	});
	return repositoryAccess(`${prefix}/${image}`, PUSH_ACTIONS);
}

@Injectable()
export class JobRegistryCredentialService {
	private readonly logger = new Logger(JobRegistryCredentialService.name);

	constructor(private readonly registries: MachineRegistryCredentialService) {}

	createWorkloadBackup(
		job: Job,
		payload: StoredJobMember<'createWorkloadBackup'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.snapshot, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	buildTarget(
		job: Job,
		payload: StoredJobMember<'buildImage'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			payload.registry ? [pushAccess(payload.registry, payload.image)] : [],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	filesImage(
		job: Job,
		{ registry, filesImage }: StoredJobMember<'prepareCompose'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			registry,
			sources?.registry,
			[pushAccess(registry, filesImage)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	buildMirror(
		job: Job,
		payload: Pick<StoredJobMember<'buildImage'>, 'mirrorRegistry'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.mirrorRegistry,
			sources?.mirrorRegistry,
			[namespaceAccess(REGISTRY_REPOSITORY.MIRROR_NAMESPACE, PULL_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	publishSource(
		job: Job,
		payload: StoredJobMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.sourceRegistry,
			sources?.sourceRegistry,
			[repositoryAccess(payload.sourceRef, PULL_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	publishDestination(
		job: Job,
		payload: StoredJobMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.destinationRegistry,
			sources?.destinationRegistry,
			[repositoryAccess(payload.destinationRef, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	inspectSnapshot(
		job: Job,
		payload: StoredJobMember<'inspectSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.snapshot, PULL_ACTIONS)],
			REGISTRY_TOKEN.PULL_TTL_SECONDS
		);
	}

	snapshotWorkload(
		job: Job,
		payload: StoredJobMember<'snapshotWorkload'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.reference, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	async buildSources(
		job: Job,
		registries: readonly Registry[],
		registryIds: readonly (string | null)[] | undefined
	): Promise<Registry[]> {
		const settled = await Promise.allSettled(
			registries.map((registry, index) =>
				this.registry(
					job,
					registry,
					registryIds?.[index],
					[namespaceAccess(registry.project ?? '', PULL_ACTIONS)],
					REGISTRY_TOKEN.PUSH_TTL_SECONDS
				)
			)
		);
		rejectTransient(settled);
		return settled.flatMap((result, index) => {
			if (result.status === 'fulfilled') return [result.value];
			this.logger.warn(
				`Skipping source registry ${registries[index].url} for build job ${job.id}: ${errorMessage(result.reason)}`
			);
			return [];
		});
	}

	private registry(
		job: Job,
		registry: Registry,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry> {
		return this.registries.authorize(
			job.machineId,
			registry,
			registryId,
			access,
			ttlSeconds
		);
	}

	private async optionalRegistry(
		job: Job,
		registry: Registry | undefined,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry | undefined> {
		return registry
			? this.registry(job, registry, registryId, access, ttlSeconds)
			: undefined;
	}
}

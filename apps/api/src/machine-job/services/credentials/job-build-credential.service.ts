/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { JobPayload } from '../../../machine/dto/contract/job-payload.dto';
import { ObjectStorageService } from '../../../object-storage/services/object-storage.service';
import type { Job } from '../../entities/job.entity';
import type { JobRegistrySources } from '../../schemas/job-registry-sources.schema';
import type { StoredJobMember } from '../../types/stored-job-payload.types';
import { JobBuildCipher } from '../job-build-cipher.service';
import { JobRegistryCredentialService } from './job-registry-credential.service';

@Injectable()
export class JobBuildCredentialService {
	constructor(
		private readonly objectStorage: ObjectStorageService,
		private readonly builds: JobBuildCipher,
		private readonly registries: JobRegistryCredentialService
	) {}

	async buildImage(
		job: Job,
		payload: StoredJobMember<'buildImage'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [contexts, sourceRegistries, registry, mirrorRegistry] =
			await Promise.all([
				this.objectStorage.getBuildContextDownloads(
					payload.ownerId,
					payload.contexts.map(({ hash }) => hash)
				),
				this.registries.buildSources(
					job,
					payload.sourceRegistries,
					sources?.sourceRegistries
				),
				this.registries.buildTarget(job, payload, sources),
				this.registries.buildMirror(job, payload, sources),
			]);
		const { definition, git, sealedInputs, ...build } = payload;
		return {
			buildImage: {
				...build,
				...this.builds.open(
					{ jobId: job.id, organizationId: payload.ownerId },
					{ definition, git, sealedInputs }
				),
				contexts,
				sourceRegistries,
				registry,
				mirrorRegistry,
			},
		};
	}

	async prepareCompose(
		job: Job,
		payload: StoredJobMember<'prepareCompose'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const { git, sealedInputs, ...request } = payload;
		const [contexts, registry, mirrorRegistry] = await Promise.all([
			this.objectStorage.getBuildContextDownloads(
				payload.ownerId,
				payload.contexts.map(({ hash }) => hash)
			),
			this.registries.filesImage(job, payload, sources),
			this.registries.buildMirror(job, payload, sources),
		]);
		return {
			prepareCompose: {
				...request,
				...this.builds.openCompose(
					{ jobId: job.id, organizationId: payload.ownerId },
					{ git, sealedInputs }
				),
				contexts,
				registry,
				mirrorRegistry,
			},
		};
	}
}

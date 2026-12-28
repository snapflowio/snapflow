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
import type { Job } from '../../entities/job.entity';
import type { JobRegistrySources } from '../../schemas/job-registry-sources.schema';
import type { StoredJobMember } from '../../types/stored-job-payload.types';
import { JobRegistryCredentialService } from './job-registry-credential.service';

@Injectable()
export class JobSnapshotCredentialService {
	constructor(private readonly registries: JobRegistryCredentialService) {}

	async publishSnapshot(
		job: Job,
		payload: StoredJobMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [sourceRegistry, destinationRegistry] = await Promise.all([
			this.registries.publishSource(job, payload, sources),
			this.registries.publishDestination(job, payload, sources),
		]);
		return {
			publishSnapshot: { ...payload, sourceRegistry, destinationRegistry },
		};
	}

	async inspectSnapshot(
		job: Job,
		payload: StoredJobMember<'inspectSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		return {
			inspectSnapshot: {
				...payload,
				registry: await this.registries.inspectSnapshot(job, payload, sources),
			},
		};
	}

	async snapshotWorkload(
		job: Job,
		payload: StoredJobMember<'snapshotWorkload'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		return {
			snapshotWorkload: {
				...payload,
				registry: await this.registries.snapshotWorkload(job, payload, sources),
			},
		};
	}
}

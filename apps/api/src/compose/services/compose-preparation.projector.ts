/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BuildReservationService } from '../../build/services/build-reservation.service';
import { FilesImageService } from '../../build/services/files-image.service';
import { JobProjector } from '../../machine-job/decorators/job-projector.decorator';
import { Job } from '../../machine-job/entities/job.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { JobBuildCipher } from '../../machine-job/services/job-build-cipher.service';
import type {
	JobProjection,
	JobTypeProjector,
} from '../../machine-job/types/job-projection.types';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { ComposeProjectStore } from './compose-project-store.service';

@JobProjector()
@Injectable()
export class ComposePreparationProjector implements JobTypeProjector {
	readonly projections: ReadonlyMap<JobType, JobProjection> = new Map([
		[JobType.PREPARE_COMPOSE, (job: Job) => this.project(job)],
	]);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly store: ComposeProjectStore,
		private readonly builds: JobBuildCipher,
		private readonly filesImages: FilesImageService,
		private readonly reservations: BuildReservationService
	) {}

	private async project(job: Job): Promise<void> {
		const result = this.builds.openComposeResult(job);
		if (result) {
			const manager = this.entityManager.fork();
			const builder = await manager.findOne(
				Workload,
				{ id: job.resourceId, ownerKind: WorkloadOwnerKind.BUILD },
				{ fields: ['organizationId', 'ownerId', 'deploymentId'] }
			);
			if (builder) {
				if (result.filesImage) {
					await this.filesImages.record(job, builder, result.filesImage);
				}
				await this.store.savePrepared(builder.ownerId, job.id, result);
			}
			await manager.nativeUpdate(Job, { id: job.id }, { resultMetadata: null });
		}
		await this.reservations.release(job.resourceId);
	}
}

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
import { SERVICE_MOUNT_LIMITS } from '@snapflow/schemas/service/constants/service-mount.constants';
import {
	BUILD_CAPACITY_WAIT_MINUTES,
	SOURCE_READER_RESOURCES,
} from '../../build/constants/build.constants';
import { BuildReservationService } from '../../build/services/build-reservation.service';
import { FilesImageService } from '../../build/services/files-image.service';
import type { CheckoutInputs } from '../../build/utils/build-git-source.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import type { PrepareComposeResult } from '../../machine/dto/contract/prepare-compose.dto';
import { TERMINAL_JOB_STATUSES } from '../../machine-job/constants/job-execution.constants';
import { Job } from '../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobBuildCipher } from '../../machine-job/services/job-build-cipher.service';
import { JobSettlementService } from '../../machine-job/services/job-settlement.service';
import {
	type ComposePreparationRequest,
	MachineJobDispatchService,
} from '../../machine-job/services/machine-job-dispatch.service';
import { waitForRoom } from '../../placement/utils/room-wait.util';
import type { Service } from '../../service/entities/service.entity';
import { ServicePlacementService } from '../../service/services/relocation/service-placement.service';
import {
	COMPOSE_LOG,
	COMPOSE_PREPARATION,
} from '../constants/compose.constants';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import { ComposeProjectStore } from './compose-project-store.service';

export interface ComposePreparationInputs
	extends Pick<
		ComposePreparationRequest,
		| 'composeFile'
		| 'composePath'
		| 'patches'
		| 'variables'
		| 'environmentFile'
		| 'mountedFiles'
	> {
	image: string;
	checkout?: () => Promise<CheckoutInputs>;
}

@Injectable()
export class ComposePreparationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly reservations: BuildReservationService,
		private readonly placements: ServicePlacementService,
		private readonly dispatch: MachineJobDispatchService,
		private readonly jobs: JobSettlementService,
		private readonly store: ComposeProjectStore,
		private readonly filesImages: FilesImageService,
		private readonly builds: JobBuildCipher
	) {}

	async prepare(
		context: DeploymentStepContext,
		service: Service,
		inputs: ComposePreparationInputs
	): Promise<PrepareComposeResult> {
		const started =
			(await this.interrupted(context, service)) ??
			(await this.start(context, service, inputs));
		const job = await this.jobs.settle(started.id, {
			timeoutSeconds: COMPOSE_PREPARATION.SETTLEMENT_SECONDS,
			abandonReason: COMPOSE_PREPARATION.ABANDONED_REASON,
			signal: context.signal,
			interruption: context.interruption,
			assertNeeded: () => this.assertRunning(started),
		});
		if (
			!job ||
			job.executionResult?.errorCode === JobErrorCode.BUILD_TIMED_OUT
		) {
			throw COMPOSE_ERRORS.preparationTimedOut();
		}
		if (job.status !== JobStatus.COMPLETED) {
			throw COMPOSE_ERRORS.preparationFailed(job.errorMessage);
		}
		return this.result(context, service.id, job);
	}

	private async result(
		{ deployment }: DeploymentStepContext,
		serviceId: string,
		job: Job
	): Promise<PrepareComposeResult> {
		const reported = this.builds.openComposeResult(job);
		if (reported) {
			await this.store.savePrepared(serviceId, job.id, reported);
			return reported;
		}
		const stored = await this.store.findPrepared(serviceId, deployment.id);
		if (!stored) throw COMPOSE_ERRORS.preparationFailed(null);
		return stored;
	}

	private async interrupted(
		{ deployment, log }: DeploymentStepContext,
		service: Service
	): Promise<Job | null> {
		const jobId = await this.store.preparationJobId(service.id, deployment.id);
		const job =
			jobId && (await this.entityManager.fork().findOne(Job, { id: jobId }));
		if (!job) return null;
		await log([COMPOSE_LOG.reattached]);
		return job;
	}

	private async assertRunning({ id, resourceId }: Job): Promise<void> {
		try {
			await this.reservations.assertHeld(resourceId);
		} catch (error) {
			const finished = await this.entityManager
				.fork()
				.count(Job, { id, status: { $in: [...TERMINAL_JOB_STATUSES] } });
			if (finished === 0) throw error;
		}
	}

	private async start(
		context: DeploymentStepContext,
		service: Service,
		{ image, checkout, ...inputs }: ComposePreparationInputs
	): Promise<Job> {
		const placement = (await this.placements.resolve(service)).request;
		const filesImage = this.filesImages.target(service);
		return waitForRoom(context, {
			noRoom: COMPOSE_ERRORS.noCapacity,
			minutes: BUILD_CAPACITY_WAIT_MINUTES,
			reserve: async () => {
				const source = await checkout?.();
				return this.entityManager.fork().transactional(async (manager) => {
					const { workloadId, machineId, reservation } =
						await this.reservations.reserve(manager, {
							service,
							placement,
							image,
							deploymentId: context.deployment.id,
							resources: SOURCE_READER_RESOURCES,
						});
					const job = await this.dispatch.prepareCompose(manager, {
						...inputs,
						...source,
						machineId,
						workloadId,
						ownerId: service.organizationId,
						projectName: service.appName,
						filesImage: filesImage.image,
						registry: filesImage.registry,
						maximumFileBytes: COMPOSE_PREPARATION.MAXIMUM_FILE_BYTES,
						maximumSecretBytes: SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES,
						timeoutSeconds: COMPOSE_PREPARATION.TIMEOUT_SECONDS,
						reservation,
					});
					await this.store.begin(
						manager,
						service.id,
						context.deployment.id,
						job.id
					);
					return job;
				});
			},
		});
	}
}

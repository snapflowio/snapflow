/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { isRetryableWorkerError } from '../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import { Machine } from '../../machine/entities/machine.entity';
import { JobProjector } from '../../machine-job/decorators/job-projector.decorator';
import { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import type {
	JobProjection,
	JobTypeProjector,
} from '../../machine-job/types/job-projection.types';
import { SNAPSHOT_CREATING_STATES } from '../constants/snapshot.constants';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import {
	publishSnapshotBuildSettled,
	SnapshotBuildSettledEvent,
} from '../events/snapshot-build-settled.event';
import { SnapshotRepository } from '../repositories/snapshot.repository';
import {
	failedOnHost,
	withinPlacementWindow,
} from '../utils/snapshot-placement-retry.util';
import { SnapshotPublicationService } from './creation/snapshot-publication.service';
import { SnapshotActivationService } from './distribution/snapshot-activation.service';

const INSPECT_FAILURE_REASON = 'Failed to inspect the snapshot image';
const PUBLISH_FAILURE_REASON = 'Failed to publish snapshot';
const BUILD_FAILURE_REASON = 'Failed to build snapshot';
const INVALID_RESULT_REASON = 'The machine returned an invalid snapshot result';

@JobProjector()
@Injectable()
export class SnapshotJobProjector implements JobTypeProjector {
	readonly projections: ReadonlyMap<JobType, JobProjection> = new Map<
		JobType,
		JobProjection
	>([
		[JobType.INSPECT_SNAPSHOT_IN_REGISTRY, (job) => this.projectInspect(job)],
		[JobType.PUBLISH_SNAPSHOT, (job) => this.projectPublish(job)],
		[JobType.BUILD_SNAPSHOT, (job) => this.projectBuild(job)],
	]);

	private readonly logger = new Logger(SnapshotJobProjector.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly publication: SnapshotPublicationService,
		private readonly activation: SnapshotActivationService,
		private readonly eventEmitter: EventEmitter2
	) {}

	async projectInspect(job: Job): Promise<void> {
		if (!isValidUuid(job.resourceId)) return;
		const snapshot = await this.entityManager.findOne(Snapshot, {
			id: job.resourceId,
			initialMachineId: job.machineId,
			state: SnapshotState.PULLING,
		});
		if (!snapshot) return;
		if (job.status !== JobStatus.COMPLETED) {
			await this.settleFailure(
				job,
				snapshot,
				SnapshotState.ERROR,
				INSPECT_FAILURE_REASON
			);
			return;
		}
		const result = job.resultMetadata?.inspectSnapshot;
		if (!result) {
			await this.fail(snapshot, SnapshotState.ERROR, INVALID_RESULT_REASON);
			return;
		}
		const inspected = snapshot.ref
			? snapshot
			: await this.publication.recordInspection(snapshot, result);
		if (!inspected) return;
		const machine = await this.entityManager.findOne(Machine, {
			id: job.machineId,
		});
		if (!machine) return;
		await this.publication.publish(inspected, machine);
	}

	async projectPublish(job: Job): Promise<void> {
		const snapshots = await this.entityManager.find(Snapshot, {
			initialMachineId: job.machineId,
			ref: job.resourceId,
			state: SnapshotState.PULLING,
		});
		for (const snapshot of snapshots) {
			if (
				job.status !== JobStatus.COMPLETED &&
				(await this.republishedFromOwnSource(job, snapshot))
			) {
				continue;
			}
			await this.project(
				job,
				snapshot,
				SnapshotState.ERROR,
				PUBLISH_FAILURE_REASON
			);
		}
	}

	private async republishedFromOwnSource(
		job: Job,
		snapshot: Snapshot
	): Promise<boolean> {
		try {
			if (await this.publication.publishesFromSourceOf(snapshot, job)) {
				return false;
			}
			await this.publication.publish(snapshot, { id: job.machineId });
		} catch (error) {
			if (isRetryableWorkerError(error)) throw error;
			this.logger.error(
				`Could not publish snapshot ${snapshot.id} from its own source: ${errorMessage(error)}`
			);
			await this.fail(snapshot, SnapshotState.ERROR, PUBLISH_FAILURE_REASON);
		}
		return true;
	}

	async projectBuild(job: Job): Promise<void> {
		if (job.status !== JobStatus.COMPLETED) {
			publishSnapshotBuildSettled(
				this.eventEmitter,
				this.logger,
				new SnapshotBuildSettledEvent(job.machineId, [job.resourceId])
			);
		}
		const snapshots = await this.entityManager.find(
			Snapshot,
			{
				initialMachineId: job.machineId,
				buildInfo: { snapshotRef: job.resourceId },
				state: SnapshotState.BUILDING,
			},
			{ populate: ['buildInfo'] }
		);
		for (const snapshot of snapshots) {
			await this.project(
				job,
				snapshot,
				SnapshotState.BUILD_FAILED,
				BUILD_FAILURE_REASON
			);
		}
	}

	private async project(
		job: Job,
		snapshot: Snapshot,
		failedState: SnapshotState,
		failureReason: string
	): Promise<void> {
		if (job.status !== JobStatus.COMPLETED) {
			await this.settleFailure(job, snapshot, failedState, failureReason);
			return;
		}
		const result =
			job.resultMetadata?.buildSnapshot ?? job.resultMetadata?.publishSnapshot;
		if (!result) {
			await this.fail(snapshot, failedState, INVALID_RESULT_REASON);
			return;
		}
		const accepted = await this.publication.recordPublishedImage(
			snapshot,
			result
		);
		if (accepted) {
			await this.activation.activateIfHeld(snapshot);
		}
	}

	private async settleFailure(
		job: Job,
		snapshot: Snapshot,
		failedState: SnapshotState,
		failureReason: string
	): Promise<void> {
		if (failedOnHost(job) && withinPlacementWindow(snapshot)) {
			this.logger.warn(
				`${job.type} job ${job.id} failed on machine ${job.machineId} for snapshot ${snapshot.id}; placing it again: ${job.errorMessage}`
			);
			await this.snapshotRepository.releaseInitialMachine(snapshot.id, [
				snapshot.state,
			]);
			return;
		}
		this.logger.error(
			`${job.type} job ${job.id} failed for snapshot ${snapshot.id}: ${job.errorMessage}`
		);
		await this.fail(snapshot, failedState, job.errorMessage || failureReason);
	}

	private async fail(
		snapshot: Snapshot,
		state: SnapshotState,
		errorReason: string
	): Promise<void> {
		await this.snapshotRepository.update(snapshot.id, {
			updateData: { state, errorReason },
			from: SNAPSHOT_CREATING_STATES,
		});
	}
}

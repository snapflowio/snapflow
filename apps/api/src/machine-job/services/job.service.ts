/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { context as otelContext, propagation } from '@opentelemetry/api';
import {
	TRACE_PARENT_HEADER,
	TRACE_STATE_HEADER,
	type TraceContext,
} from '../../common/types/trace-context.types';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import {
	errorConstraint,
	errorMessage,
} from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MachineJobNotificationService } from '../../machine/services/machine-job-notification.service';
import {
	JOB_SUPERSEDED_MESSAGE,
	UNFINISHED_JOB_STATUSES,
} from '../constants/job-execution.constants';
import { Job } from '../entities/job.entity';
import { JobProjectionStatus } from '../enums/job-projection-status.enum';
import { JobStatus } from '../enums/job-status.enum';
import { JobType } from '../enums/job-type.enum';
import { JobConflictException } from '../exceptions/job-conflict.exception';
import type { JobRegistrySources } from '../schemas/job-registry-sources.schema';
import type { ResourceTypeForJobType } from '../types/job-type-map.types';
import type { StoredJobPayload } from '../types/stored-job-payload.types';

const INCOMPLETE_JOB_CONSTRAINTS: ReadonlySet<string> = new Set([
	'IDX_UNIQUE_INCOMPLETE_JOB',
	'IDX_UNIQUE_INCOMPLETE_BACKUP_JOB',
	'IDX_UNIQUE_INCOMPLETE_CONTAINER_RESTART',
]);

export interface CreateJobOptions {
	id?: string;
	assignmentGeneration?: number;
	supersedePending?: boolean;
	registrySources?: JobRegistrySources;
	maxAttempts?: number;
}

@Injectable()
export class JobService {
	private readonly logger = new Logger(JobService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineNotifications: MachineJobNotificationService
	) {}

	async createJob<T extends JobType>(
		manager: EntityManager | null,
		type: T,
		machineId: string,
		resourceType: ResourceTypeForJobType<T>,
		resourceId: string,
		payload?: StoredJobPayload,
		options: CreateJobOptions = {}
	): Promise<Job> {
		const job = new Job({
			id: options.id,
			type,
			machineId,
			resourceType,
			resourceId,
			assignmentGeneration: options.assignmentGeneration,
			status: JobStatus.PENDING,
			payload,
			registrySources: options.registrySources,
			maxAttempts: options.maxAttempts,
			traceContext: this.captureTraceContext(),
		});
		const insert = async (entityManager: EntityManager): Promise<void> => {
			if (options.supersedePending) {
				await this.supersedePendingJobs(entityManager, job);
			}
			entityManager.persist(job);
		};

		try {
			if (manager) {
				await insert(manager);
			} else {
				await this.entityManager.transactional(
					async (entityManager) => {
						await insert(entityManager);
						await entityManager.flush();
					},
					{ propagation: TransactionPropagation.REQUIRED }
				);
			}

			const contextInfo = resourceId ? `${resourceType} ${resourceId}` : 'N/A';

			this.logger.debug(
				`Created job ${job.id} of type ${type} for ${contextInfo} on machine ${machineId}`
			);

			this.machineNotifications.notify(job.machineId, job.id);

			return job;
		} catch (error: unknown) {
			throw this.creationError(error, job);
		}
	}

	async cancel(
		manager: EntityManager,
		jobId: string,
		reason: string
	): Promise<void> {
		const job = await manager.findOne(
			Job,
			{ id: jobId, status: { $in: [...UNFINISHED_JOB_STATUSES] } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		if (!job) return;
		if (job.status === JobStatus.IN_PROGRESS) {
			job.heldUntil = job.leaseExpiresAt;
			this.machineNotifications.notify(job.machineId, job.id);
		}
		job.leaseToken = null;
		job.leaseExpiresAt = null;
		job.leasedBySessionId = null;
		job.status = JobStatus.FAILED;
		job.completedAt = await databaseNow(manager);
		job.errorMessage = reason;
		job.projectionStatus = JobProjectionStatus.PENDING;
		await manager.flush();
	}

	private creationError(error: unknown, job: Job): unknown {
		if (!isUniqueViolation(error)) {
			this.logger.error(`Error creating job: ${errorMessage(error)}`);
			return error;
		}
		const constraint = errorConstraint(error);
		if (constraint && INCOMPLETE_JOB_CONSTRAINTS.has(constraint)) {
			this.logger.error(
				`An incomplete job already exists for ${job.resourceType} ${job.resourceId} on machine ${job.machineId}`
			);
		}
		return new JobConflictException();
	}

	private async supersedePendingJobs(
		manager: EntityManager,
		job: Job
	): Promise<void> {
		const now = await databaseNow(manager);
		const superseded = await manager.nativeUpdate(
			Job,
			{
				type: job.type,
				machineId: job.machineId,
				resourceType: job.resourceType,
				resourceId: job.resourceId,
				status: JobStatus.PENDING,
				leaseToken: null,
			},
			{
				status: JobStatus.FAILED,
				completedAt: now,
				errorMessage: `${JOB_SUPERSEDED_MESSAGE} ${job.id}`,
				projectionStatus: JobProjectionStatus.NOT_REQUIRED,
				updatedAt: now,
			}
		);
		if (superseded > 0) {
			this.logger.debug(
				`Job ${job.id} superseded ${superseded} pending ${job.type} jobs for ${job.resourceType} ${job.resourceId}`
			);
		}
	}

	private captureTraceContext(): TraceContext | null {
		try {
			const carrier: Record<string, string> = {};
			propagation.inject(otelContext.active(), carrier);
			const traceparent = carrier[TRACE_PARENT_HEADER];
			if (!traceparent) {
				return null;
			}
			const tracestate = carrier[TRACE_STATE_HEADER];
			return tracestate ? { traceparent, tracestate } : { traceparent };
		} catch (error: unknown) {
			this.logger.warn(
				`Failed to capture trace context: ${errorMessage(error)}`
			);
			return null;
		}
	}
}

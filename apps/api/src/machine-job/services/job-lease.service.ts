/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { recordOperationDuration } from '../../infra/logging/utils/operation-observability.util';
import type { JobRegistries } from '../../machine/dto/contract/registry.dto';
import type { JobTransfers } from '../../machine/dto/contract/volume-job-payload.dto';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineSessionService } from '../../machine/services/connection/machine-session.service';
import { MachineAssessmentService } from '../../machine/services/qualification/machine-assessment.service';
import { MachineReliabilityService } from '../../machine/services/qualification/machine-reliability.service';
import {
	JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS,
	JOB_CREDENTIALS_UNAVAILABLE_MESSAGE,
	JOB_LEASE_DURATION_MILLISECONDS,
	JOB_LEASE_EXPIRY_BATCH_SIZE,
	JOB_LEASE_EXPIRY_MACHINE_BATCH_SIZE,
	RELIABILITY_EXEMPT_JOB_TYPES,
} from '../constants/job-execution.constants';
import { type JobDto, toJobDto } from '../dto/job.dto';
import { Job } from '../entities/job.entity';
import { JobStatus } from '../enums/job-status.enum';
import { machinesWithExpiredLeases } from '../queries/expired-lease.query';
import {
	releaseHeldJobs,
	UNHELD_RESOURCE_SQL,
} from '../queries/held-job.query';
import { abandonJobLease } from '../utils/abandoned-job-lease.util';
import { assertActiveLease } from '../utils/active-job-lease.util';
import { transientCredentialRetryAt } from '../utils/job-credential-retry.util';
import { jobNotFound } from '../utils/job-error.util';
import { isTransientPlatformError } from '../utils/transient-error.util';
import { JobCredentialService } from './credentials/job-credential.service';

interface ExpiredLeaseResult {
	requeued: Job[];
	failed: Job[];
}

interface ClaimedLeases {
	redelivered: Job[];
	leased: Job[];
	revokedJobIds: string[];
}

interface CredentialFailure {
	reason: string;
	transient: boolean;
}

interface CredentialedJobs {
	delivered: JobDto[];
	undeliverable: Map<string, CredentialFailure>;
}

export interface JobClaim {
	machineId: string;
	machineSessionId: string;
	heldJobIds: readonly string[];
	limit: number;
}

export interface JobClaimResult {
	jobs: JobDto[];
	revokedJobIds: string[];
}

@Injectable()
export class JobLeaseService {
	private readonly logger = new Logger(JobLeaseService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessionService: MachineSessionService,
		private readonly reliability: MachineReliabilityService,
		private readonly assessments: MachineAssessmentService,
		private readonly credentials: JobCredentialService
	) {}

	async claim(claim: JobClaim): Promise<JobClaimResult> {
		const { machineId, machineSessionId, heldJobIds, limit } = claim;
		const { redelivered, leased, revokedJobIds } =
			await this.entityManager.transactional(
				async (manager): Promise<ClaimedLeases> => {
					const now = await databaseNow(manager);
					const machine = await this.machineSessionService.assertCurrent(
						manager,
						machineId,
						machineSessionId,
						now
					);
					const revokedJobIds = await releaseHeldJobs(
						manager,
						machineId,
						heldJobIds,
						now
					);
					if (machine.state !== MachineState.READY) {
						return { redelivered: [], leased: [], revokedJobIds };
					}

					const unheld = await this.extendUnheldLeases(manager, claim, now);
					const remaining = limit - unheld.length;
					const pending =
						remaining > 0
							? await this.leasePendingJobs(
									manager,
									machineId,
									machineSessionId,
									remaining,
									now
								)
							: [];
					return { redelivered: unheld, leased: pending, revokedJobIds };
				},
				{ propagation: TransactionPropagation.REQUIRED }
			);
		const jobs = [...redelivered, ...leased];
		if (jobs.length === 0) return { jobs: [], revokedJobIds };
		this.logger.debug(
			`Leased ${leased.length} pending and redelivered ${redelivered.length} leased jobs to machine ${machineId}`
		);
		const observedAt = Date.now();
		for (const job of jobs) {
			recordOperationDuration(
				'machine.job.claim_delay',
				Math.max(0, observedAt - job.createdAt.getTime()),
				{ 'job.type': job.type }
			);
		}
		const { delivered, undeliverable } = await this.withCredentials(
			jobs,
			machineSessionId
		);
		if (undeliverable.size > 0) {
			await this.settleUndeliverable(
				jobs.filter(({ id }) => undeliverable.has(id)),
				undeliverable,
				new Set(redelivered.map(({ id }) => id))
			);
		}
		return { jobs: delivered, revokedJobIds };
	}

	private async withCredentials(
		jobs: readonly Job[],
		machineSessionId: string
	): Promise<CredentialedJobs> {
		const hydrated = await Promise.allSettled(
			jobs.map((job) => this.credentials.hydrate(job))
		);
		const delivered: JobDto[] = [];
		const undeliverable = new Map<string, CredentialFailure>();
		hydrated.forEach((result, index) => {
			const job = jobs[index];
			if (result.status === 'fulfilled') {
				delivered.push({
					...toJobDto(job, result.value),
					redelivered: job.leasedBySessionId !== machineSessionId,
				});
				return;
			}
			const reason = errorMessage(result.reason);
			this.logger.error(
				`Failed to issue credentials for ${job.type} job ${job.id}: ${reason}`
			);
			undeliverable.set(job.id, {
				reason,
				transient: isTransientPlatformError(result.reason),
			});
		});
		return { delivered, undeliverable };
	}

	private async settleUndeliverable(
		jobs: readonly Job[],
		failures: ReadonlyMap<string, CredentialFailure>,
		redeliveredIds: ReadonlySet<string>
	): Promise<void> {
		await this.detached().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const locked = await manager.find(
				Job,
				{
					$or: jobs.map(({ id, leaseToken }) => ({ id, leaseToken })),
					status: JobStatus.IN_PROGRESS,
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			for (const job of locked) {
				const failure = failures.get(job.id);
				const message = `${JOB_CREDENTIALS_UNAVAILABLE_MESSAGE}: ${failure?.reason}`;
				if (!failure?.transient) {
					abandonJobLease(
						job,
						now,
						message,
						addMilliseconds(now, JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS)
					);
					continue;
				}
				const retryAt = transientCredentialRetryAt(job, now);
				if (redeliveredIds.has(job.id)) {
					job.availableAt = retryAt;
					job.leaseExpiresAt = this.leaseExpiry(retryAt);
					continue;
				}
				job.attempt -= 1;
				abandonJobLease(job, now, message, retryAt);
			}
		});
	}

	private async extendUnheldLeases(
		manager: EntityManager,
		{ machineId, heldJobIds, limit }: JobClaim,
		now: Date
	): Promise<Job[]> {
		const jobs = await manager
			.createQueryBuilder(Job, 'job')
			.select('*')
			.where({
				machineId,
				status: JobStatus.IN_PROGRESS,
				leaseExpiresAt: { $gt: now },
				availableAt: { $lte: now },
				id: { $nin: [...heldJobIds] },
			})
			.orderBy({ 'job.createdAt': 'ASC', 'job.id': 'ASC' })
			.limit(limit)
			.setLockMode(LockMode.PESSIMISTIC_PARTIAL_WRITE)
			.getResultList();
		for (const job of jobs) job.leaseExpiresAt = this.leaseExpiry(now);
		return jobs;
	}

	private async leasePendingJobs(
		manager: EntityManager,
		machineId: string,
		machineSessionId: string,
		limit: number,
		now: Date
	): Promise<Job[]> {
		const jobs = await manager
			.createQueryBuilder(Job, 'job')
			.select('*')
			.where({
				machineId,
				status: JobStatus.PENDING,
				availableAt: { $lte: now },
			})
			.andWhere('job.attempt < job."maxAttempts"')
			.andWhere(UNHELD_RESOURCE_SQL, [now])
			.orderBy({ 'job.createdAt': 'ASC', 'job.id': 'ASC' })
			.limit(limit)
			.setLockMode(LockMode.PESSIMISTIC_PARTIAL_WRITE)
			.getResultList();
		for (const job of jobs) {
			job.status = JobStatus.IN_PROGRESS;
			job.startedAt ??= now;
			job.attempt += 1;
			job.leaseToken = randomUUID();
			job.leaseExpiresAt = this.leaseExpiry(now);
			job.leasedBySessionId = machineSessionId;
		}
		return jobs;
	}

	async expireLeases(): Promise<ExpiredLeaseResult> {
		const result: ExpiredLeaseResult = { requeued: [], failed: [] };
		const machineIds = await machinesWithExpiredLeases(
			this.entityManager,
			await databaseNow(this.entityManager),
			JOB_LEASE_EXPIRY_MACHINE_BATCH_SIZE
		);
		for (const machineId of machineIds) {
			try {
				const { requeued, failed } = await this.expireMachineLeases(machineId);
				result.requeued.push(...requeued);
				result.failed.push(...failed);
			} catch (error) {
				this.logger.error(
					`Could not expire the job leases of machine ${machineId}: ${errorMessage(error)}`,
					errorStack(error)
				);
			}
		}
		return result;
	}

	private expireMachineLeases(machineId: string): Promise<ExpiredLeaseResult> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const jobs = await manager.find(
				Job,
				{
					machineId,
					status: JobStatus.IN_PROGRESS,
					leaseExpiresAt: { $lte: now },
				},
				{
					lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
					orderBy: { leaseExpiresAt: 'ASC' },
					limit: JOB_LEASE_EXPIRY_BATCH_SIZE,
				}
			);
			const result: ExpiredLeaseResult = { requeued: [], failed: [] };
			let lapsed = false;
			for (const job of jobs) {
				if (
					!RELIABILITY_EXEMPT_JOB_TYPES.has(job.type) &&
					(await this.reliability.recordLeaseExpiry(manager, job, now))
				) {
					lapsed = true;
				}
				const transition = abandonJobLease(
					job,
					now,
					`Job lease expired after ${job.attempt} attempts`
				);
				result[transition].push(job);
			}
			await manager.flush();
			if (lapsed) await this.assessments.assess(manager, machineId);
			return result;
		});
	}

	async renewLease(
		machineId: string,
		machineSessionId: string,
		jobId: string,
		leaseToken: string,
		attempt: number,
		refreshTransfers: boolean
	): Promise<JobDto> {
		const job = await this.entityManager.transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				await this.machineSessionService.assertCurrent(
					manager,
					machineId,
					machineSessionId,
					now
				);
				const lockedJob = await manager.findOne(
					Job,
					{ id: jobId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!lockedJob) throw new NotFoundException(jobNotFound(jobId));
				assertActiveLease(lockedJob, machineId, leaseToken, attempt, now);

				lockedJob.leasedBySessionId = machineSessionId;
				lockedJob.leaseExpiresAt = this.leaseExpiry(now);
				return lockedJob;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		const [registries, transfers] = await Promise.all([
			this.refreshedRegistries(job),
			refreshTransfers ? this.renewedTransfers(job) : undefined,
		]);
		return toJobDto(job, undefined, registries, transfers);
	}

	private async renewedTransfers(job: Job): Promise<JobTransfers | undefined> {
		try {
			return await this.credentials.renewTransfers(job);
		} catch (error) {
			this.logger.warn(
				`Kept the current object storage access of ${job.type} job ${job.id}: ${errorMessage(error)}`
			);
			return undefined;
		}
	}

	private async refreshedRegistries(
		job: Job
	): Promise<JobRegistries | undefined> {
		try {
			return await this.credentials.refreshRegistries(job);
		} catch (error) {
			this.logger.warn(
				`Kept the current registry credentials of ${job.type} job ${job.id}: ${errorMessage(error)}`
			);
			return undefined;
		}
	}

	private detached(): EntityManager {
		return this.entityManager.fork({ disableContextResolution: true });
	}

	private leaseExpiry(now: Date): Date {
		return addMilliseconds(now, JOB_LEASE_DURATION_MILLISECONDS);
	}
}

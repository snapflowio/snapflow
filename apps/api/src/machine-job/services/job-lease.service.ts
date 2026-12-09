/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, raw, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { recordOperationDuration } from '../../infra/logging/utils/operation-observability.util';
import type { JobRegistries } from '../../machine/dto/contract/registry.dto';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineSessionService } from '../../machine/services/connection/machine-session.service';
import { MachineAssessmentService } from '../../machine/services/qualification/machine-assessment.service';
import { MachineReliabilityService } from '../../machine/services/qualification/machine-reliability.service';
import {
	JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS,
	JOB_CREDENTIALS_UNAVAILABLE_MESSAGE,
	JOB_LEASE_DURATION_MILLISECONDS,
	JOB_LEASE_EXPIRY_BATCH_SIZE,
	VERIFICATION_JOB_TYPES,
} from '../constants/job-execution.constants';
import { type JobDto, toJobDto } from '../dto/job.dto';
import { Job } from '../entities/job.entity';
import { JobStatus } from '../enums/job-status.enum';
import { abandonJobLease } from '../utils/abandoned-job-lease.util';
import { assertActiveLease } from '../utils/active-job-lease.util';
import { transientCredentialRetryAt } from '../utils/job-credential-retry.util';
import { jobNotFound } from '../utils/job-error.util';
import { isTransientPlatformError } from '../utils/transient-error.util';
import { JobCredentialService } from './job-credential.service';

interface ExpiredLeaseResult {
	requeued: Job[];
	failed: Job[];
}

interface HandedOverJob {
	job: Job;
	previousSessionId: string;
}

export type HandedOverLease = Pick<Job, 'id' | 'leaseToken'> &
	Pick<HandedOverJob, 'previousSessionId'>;

interface ClaimedLeases {
	handedOver: HandedOverJob[];
	leased: Job[];
}

interface CredentialFailure {
	reason: string;
	transient: boolean;
}

interface CredentialedJobs {
	delivered: JobDto[];
	undeliverable: Map<string, CredentialFailure>;
}

export interface ClaimedJobs {
	jobs: JobDto[];
	leased: JobDto[];
	handedOver: HandedOverLease[];
}

const NO_CLAIMED_LEASES: ClaimedLeases = { handedOver: [], leased: [] };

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

	async claimPendingJobs(
		machineId: string,
		machineSessionId: string,
		limit: number
	): Promise<ClaimedJobs> {
		const claimed = await this.entityManager.transactional(
			async (manager): Promise<ClaimedLeases> => {
				const now = await databaseNow(manager);
				const machine = await this.machineSessionService.assertCurrent(
					manager,
					machineId,
					machineSessionId,
					now
				);
				if (machine.state !== MachineState.READY) return NO_CLAIMED_LEASES;

				const handedOver = await this.handOverSessionLeases(
					manager,
					machineId,
					machineSessionId,
					limit,
					now
				);
				const remaining = limit - handedOver.length;
				const claimedPending =
					remaining > 0
						? await this.leasePendingJobs(
								manager,
								machineId,
								machineSessionId,
								remaining,
								now
							)
						: [];
				if (handedOver.length + claimedPending.length > 0) {
					this.logger.debug(
						`Leased ${claimedPending.length} pending and handed over ${handedOver.length} in-flight jobs for machine ${machineId}`
					);
				}
				return { handedOver, leased: claimedPending };
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		const handedOverJobs = claimed.handedOver.map(({ job }) => job);
		const observedAt = Date.now();
		for (const job of [...handedOverJobs, ...claimed.leased]) {
			recordOperationDuration(
				'machine.job.claim_delay',
				Math.max(0, observedAt - job.createdAt.getTime()),
				{ 'job.type': job.type }
			);
		}
		const [handedOver, leased] = await Promise.all([
			this.withCredentials(handedOverJobs),
			this.withCredentials(claimed.leased),
		]);
		const handedOverLeases = claimed.handedOver.map(
			({ job, previousSessionId }): HandedOverLease => ({
				id: job.id,
				leaseToken: job.leaseToken,
				previousSessionId,
			})
		);
		await this.settleUndeliverable(
			machineSessionId,
			[...handedOverJobs, ...claimed.leased],
			handedOverLeases,
			handedOver.undeliverable,
			leased.undeliverable
		);
		return {
			jobs: [...handedOver.delivered, ...leased.delivered],
			leased: leased.delivered,
			handedOver: handedOverLeases.filter(
				({ id }) => !handedOver.undeliverable.has(id)
			),
		};
	}

	async returnUndelivered(
		machineSessionId: string,
		claimed: ClaimedJobs
	): Promise<void> {
		await this.releaseUndelivered(machineSessionId, claimed.leased);
		await this.revertHandover(machineSessionId, claimed.handedOver);
	}

	private async settleUndeliverable(
		machineSessionId: string,
		claimed: readonly Job[],
		handedOverLeases: readonly HandedOverLease[],
		handedOverFailures: ReadonlyMap<string, CredentialFailure>,
		leasedFailures: ReadonlyMap<string, CredentialFailure>
	): Promise<void> {
		const abandoned = new Map<string, CredentialFailure>(leasedFailures);
		for (const [id, failure] of handedOverFailures) {
			if (!failure.transient) abandoned.set(id, failure);
		}
		if (abandoned.size > 0) {
			await this.abandonUncredentialed(
				claimed.filter(({ id }) => abandoned.has(id)),
				abandoned
			);
		}
		await this.revertHandover(
			machineSessionId,
			handedOverLeases.filter(
				({ id }) => handedOverFailures.get(id)?.transient === true
			)
		);
	}

	private async withCredentials(
		jobs: readonly Job[]
	): Promise<CredentialedJobs> {
		const hydrated = await Promise.allSettled(
			jobs.map((job) => this.credentials.hydrate(job))
		);
		const delivered: JobDto[] = [];
		const undeliverable = new Map<string, CredentialFailure>();
		hydrated.forEach((result, index) => {
			const job = jobs[index];
			if (result.status === 'fulfilled') {
				delivered.push(toJobDto(job, result.value));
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

	private async abandonUncredentialed(
		jobs: readonly Job[],
		failures: ReadonlyMap<string, CredentialFailure>
	): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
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
					if (failure?.transient) {
						job.attempt -= 1;
						abandonJobLease(
							job,
							now,
							message,
							transientCredentialRetryAt(job, now)
						);
						continue;
					}
					abandonJobLease(
						job,
						now,
						message,
						addMilliseconds(now, JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS)
					);
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async releaseUndelivered(
		machineSessionId: string,
		jobs: readonly JobDto[]
	): Promise<number> {
		if (jobs.length === 0) return 0;
		const released = await this.entityManager.fork().nativeUpdate(
			Job,
			{
				$or: jobs.map(({ id, leaseToken }) => ({ id, leaseToken })),
				leasedBySessionId: machineSessionId,
				status: JobStatus.IN_PROGRESS,
			},
			{
				status: JobStatus.PENDING,
				attempt: raw('"attempt" - 1'),
				leaseToken: null,
				leaseExpiresAt: null,
				leasedBySessionId: null,
			}
		);
		this.logger.debug(
			`Released ${released} undelivered jobs leased by session ${machineSessionId}`
		);
		return released;
	}

	private async revertHandover(
		machineSessionId: string,
		leases: readonly HandedOverLease[]
	): Promise<void> {
		if (leases.length === 0) return;
		await this.entityManager.fork().transactional(async (manager) => {
			for (const { id, leaseToken, previousSessionId } of leases) {
				await manager.nativeUpdate(
					Job,
					{
						id,
						leaseToken,
						leasedBySessionId: machineSessionId,
						status: JobStatus.IN_PROGRESS,
					},
					{ leasedBySessionId: previousSessionId }
				);
			}
		});
		this.logger.debug(
			`Returned ${leases.length} undelivered handed-over jobs from session ${machineSessionId}`
		);
	}

	private async handOverSessionLeases(
		manager: EntityManager,
		machineId: string,
		machineSessionId: string,
		limit: number,
		now: Date
	): Promise<HandedOverJob[]> {
		const jobs = await manager
			.createQueryBuilder(Job, 'job')
			.select('*')
			.where({
				machineId,
				status: JobStatus.IN_PROGRESS,
				leasedBySessionId: { $ne: machineSessionId },
				leaseExpiresAt: { $gt: now },
			})
			.orderBy({ 'job.createdAt': 'ASC', 'job.id': 'ASC' })
			.limit(limit)
			.setLockMode(LockMode.PESSIMISTIC_PARTIAL_WRITE)
			.getResultList();
		return jobs.flatMap((job) => {
			const previousSessionId = job.leasedBySessionId;
			if (!previousSessionId) return [];
			job.leasedBySessionId = machineSessionId;
			job.leaseExpiresAt = this.leaseExpiry(now);
			return [{ job, previousSessionId }];
		});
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
		return this.entityManager.transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				const jobs = await manager.find(
					Job,
					{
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
				const lapsedMachines = new Set<string>();
				for (const job of jobs) {
					if (
						!VERIFICATION_JOB_TYPES.has(job.type) &&
						(await this.reliability.recordLeaseExpiry(manager, job, now))
					) {
						lapsedMachines.add(job.machineId);
					}
					const transition = abandonJobLease(
						job,
						now,
						`Job lease expired after ${job.attempt} attempts`
					);
					if (transition === 'requeued') {
						result.requeued.push(job);
					} else {
						result.failed.push(job);
					}
				}
				await manager.flush();
				for (const machineId of lapsedMachines) {
					await this.assessments.assess(manager, machineId);
				}
				return result;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async renewLease(
		machineId: string,
		machineSessionId: string,
		jobId: string,
		leaseToken: string,
		attempt: number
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
		return toJobDto(job, undefined, await this.refreshedRegistries(job));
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

	private leaseExpiry(now: Date): Date {
		return addMilliseconds(now, JOB_LEASE_DURATION_MILLISECONDS);
	}
}

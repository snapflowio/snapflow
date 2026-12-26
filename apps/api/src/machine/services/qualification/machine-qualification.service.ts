/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MACHINE_QUALIFICATION_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import { addSeconds } from '../../../common/utils/time.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { TERMINAL_JOB_STATUSES } from '../../../machine-job/constants/job-execution.constants';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobProjectionStatus } from '../../../machine-job/enums/job-projection-status.enum';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { findCurrentMachineAssessment } from '../../../marketplace/queries/machine-assessment.query';
import { hexDigest } from '../../../verification/utils/inventory-digest.util';
import {
	MACHINE_QUALIFICATION_CANARY_SNAPSHOT,
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_LIMITS,
	MACHINE_QUALIFICATION_POLICY,
	MACHINE_QUALIFICATION_RATE_LIMIT,
	MACHINE_QUALIFICATION_RATE_LIMITED_STATES,
	MACHINE_QUALIFICATION_REASON,
	MACHINE_QUALIFICATION_STATE,
} from '../../constants/machine-qualification.constants';
import type { MachineQualificationRequest } from '../../dto/contract/machine-qualification.dto';
import type { Machine } from '../../entities/machine.entity';
import { MachineAssessment } from '../../entities/machine-assessment.entity';
import { MachineQualificationChallenge } from '../../entities/machine-qualification-challenge.entity';
import type { MachineSession } from '../../entities/machine-session.entity';
import { canaryDisplaced } from '../../queries/machine-canary-displaced.query';
import { isolationHold } from '../../queries/machine-isolation.query';
import { machineTrustCoolingDown } from '../../utils/qualification/machine-assessment.util';
import {
	machineQualificationInputFingerprint,
	machineQualificationRenewalDue,
} from '../../utils/qualification/machine-qualification.util';
import { MachineSessionService } from '../connection/machine-session.service';
import { MachineJobNotificationService } from '../machine-job-notification.service';

const QUALIFICATION_CLASS = 'functional';
const ABANDONED_CHALLENGE_JOB_MESSAGE =
	'The qualification challenge was abandoned before the machine started it';

interface ChallengeOptions {
	inputFingerprint: string;
	releaseDigest: string;
	hypervisorVersion: string | null;
	canarySnapshot: string;
	requestedCheckIds: MachineQualificationRequest['requestedCheckIds'];
	now: Date;
}

interface QualificationPayloadInput
	extends Omit<ChallengeOptions, 'releaseDigest' | 'hypervisorVersion'> {
	machineId: string;
	session: MachineSession;
	machineKeyId: string;
	nonce: string;
	expiresAt: Date;
}

function qualificationJobPayload(
	input: QualificationPayloadInput
): MachineQualificationRequest {
	return {
		audience: MACHINE_QUALIFICATION_POLICY.AUDIENCE,
		challengeId: randomUUID(),
		machineId: input.machineId,
		sessionId: input.session.id,
		sessionGeneration: input.session.generation,
		machineKeyId: input.machineKeyId,
		nonce: input.nonce,
		inputFingerprint: input.inputFingerprint,
		issuedAt: input.now.toISOString(),
		expiresAt: input.expiresAt.toISOString(),
		requestedCheckIds: input.requestedCheckIds,
		workLimits: {
			maximumDurationSeconds:
				MACHINE_QUALIFICATION_POLICY.MAXIMUM_DURATION_SECONDS,
			diskSampleBytes: MACHINE_QUALIFICATION_POLICY.DISK_SAMPLE_BYTES,
			cpuIterations: MACHINE_QUALIFICATION_POLICY.CPU_ITERATIONS,
		},
		canary: {
			snapshot: input.canarySnapshot,
			cpu: MACHINE_QUALIFICATION_POLICY.CANARY_CPU,
			memoryGiB: MACHINE_QUALIFICATION_POLICY.CANARY_MEMORY_GIB,
			storageGiB: MACHINE_QUALIFICATION_POLICY.CANARY_STORAGE_GIB,
		},
	};
}

async function requestedChecks(
	manager: EntityManager,
	machineId: string
): Promise<MachineQualificationRequest['requestedCheckIds']> {
	const skipped = new Set<string>();
	if (await canaryDisplaced(manager, machineId)) {
		skipped.add(MACHINE_QUALIFICATION_CHECK.CANARY_MICROVM);
	}
	if ((await isolationHold(manager, machineId)) === null) {
		skipped.add(MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE);
	}
	return Object.values(MACHINE_QUALIFICATION_CHECK).filter(
		(check) => !skipped.has(check)
	);
}

@Injectable()
export class MachineQualificationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sessionService: MachineSessionService,
		private readonly notifications: MachineJobNotificationService
	) {}

	async ensureChallenge(
		machineId: string,
		session: MachineSession
	): Promise<void> {
		const job = await this.entityManager.transactional(
			async (manager) => {
				await lockAdvisoryKey(
					manager,
					machineId,
					MACHINE_QUALIFICATION_LOCK_NAMESPACE
				);
				const machine = await this.sessionService.assertCurrent(
					manager,
					machineId,
					session.id
				);
				if (!machine.identityKeyId || !machine.runtimeCapabilities) return null;
				const now = await databaseNow(manager);
				const options: Omit<ChallengeOptions, 'requestedCheckIds'> = {
					inputFingerprint: machineQualificationInputFingerprint(machine),
					releaseDigest: machine.runtimeCapabilities.machineReleaseDigest,
					hypervisorVersion:
						machine.runtimeCapabilities.hypervisorVersion ?? null,
					canarySnapshot: MACHINE_QUALIFICATION_CANARY_SNAPSHOT,
					now,
				};
				if (!(await this.needsChallenge(manager, machineId, options))) {
					return null;
				}
				if (!(await this.mayIssue(manager, machineId, session, now)))
					return null;
				return this.createChallenge(manager, machine, session, {
					...options,
					requestedCheckIds: await requestedChecks(manager, machineId),
				});
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		if (job) this.notifications.notify(job.machineId, job.id);
	}

	private async needsChallenge(
		manager: EntityManager,
		machineId: string,
		{
			inputFingerprint,
			releaseDigest,
			hypervisorVersion,
			now,
		}: Readonly<Omit<ChallengeOptions, 'requestedCheckIds'>>
	): Promise<boolean> {
		const assessment = await manager.findOne(MachineAssessment, { machineId });
		if (machineTrustCoolingDown(assessment, now)) return false;
		const current = await findCurrentMachineAssessment(manager, machineId);
		if (!current) return true;
		const accepted = await manager.findOne(
			MachineQualificationChallenge,
			{ machineId, state: MACHINE_QUALIFICATION_STATE.ACCEPTED },
			{ orderBy: { completedAt: 'DESC' } }
		);
		return (
			!accepted?.completedAt ||
			accepted.inputFingerprint !== inputFingerprint ||
			accepted.releaseDigest !== releaseDigest ||
			accepted.hypervisorVersion !== hypervisorVersion ||
			machineQualificationRenewalDue(accepted.completedAt, now)
		);
	}

	private async mayIssue(
		manager: EntityManager,
		machineId: string,
		session: MachineSession,
		now: Date
	): Promise<boolean> {
		const pending = await manager.findOne(
			MachineQualificationChallenge,
			{ machineId, state: MACHINE_QUALIFICATION_STATE.PENDING },
			{ orderBy: { issuedAt: 'DESC' } }
		);
		if (pending) {
			if (!(await this.abandoned(manager, pending, session, now))) {
				return false;
			}
			await this.expire(manager, pending, now);
		}
		const succeededOrRunning = await manager.count(
			MachineQualificationChallenge,
			{
				machineId,
				state: { $in: [...MACHINE_QUALIFICATION_RATE_LIMITED_STATES] },
				issuedAt: {
					$gt: addSeconds(
						now,
						-MACHINE_QUALIFICATION_RATE_LIMIT.MINIMUM_INTERVAL_SECONDS
					),
				},
			}
		);
		if (succeededOrRunning > 0) return false;
		const retriedRecently = await manager.count(MachineQualificationChallenge, {
			machineId,
			issuedAt: {
				$gt: addSeconds(
					now,
					-MACHINE_QUALIFICATION_RATE_LIMIT.RETRY_BACKOFF_SECONDS
				),
			},
		});
		return retriedRecently === 0;
	}

	private async abandoned(
		manager: EntityManager,
		challenge: MachineQualificationChallenge,
		session: MachineSession,
		now: Date
	): Promise<boolean> {
		if (
			!challenge.jobId ||
			challenge.machineSessionId !== session.id ||
			challenge.expiresAt <= now
		) {
			return true;
		}
		const job = await manager.findOne(
			Job,
			{ id: challenge.jobId },
			{ fields: ['status'] }
		);
		return !job || TERMINAL_JOB_STATUSES.has(job.status);
	}

	private async expire(
		manager: EntityManager,
		challenge: MachineQualificationChallenge,
		now: Date
	): Promise<void> {
		challenge.state = MACHINE_QUALIFICATION_STATE.EXPIRED;
		challenge.reasonCode = MACHINE_QUALIFICATION_REASON.EXPIRED;
		challenge.completedAt = now;
		if (challenge.jobId) {
			await manager.nativeUpdate(
				Job,
				{ id: challenge.jobId, status: JobStatus.PENDING, leaseToken: null },
				{
					status: JobStatus.FAILED,
					completedAt: now,
					errorMessage: ABANDONED_CHALLENGE_JOB_MESSAGE,
					projectionStatus: JobProjectionStatus.NOT_REQUIRED,
					updatedAt: now,
				}
			);
		}
		await manager.flush();
	}

	private createChallenge(
		manager: EntityManager,
		machine: Machine,
		session: MachineSession,
		{
			inputFingerprint,
			releaseDigest,
			hypervisorVersion,
			canarySnapshot,
			requestedCheckIds,
			now,
		}: Readonly<ChallengeOptions>
	): Job {
		const machineKeyId = machine.identityKeyId;
		if (!machineKeyId) {
			throw new Error('Machine qualification requires an enrolled machine key');
		}
		const nonce = randomBytes(
			MACHINE_QUALIFICATION_LIMITS.NONCE_BYTES
		).toString('base64url');
		const expiresAt = addSeconds(
			now,
			MACHINE_QUALIFICATION_POLICY.CHALLENGE_TTL_SECONDS
		);
		const payload = qualificationJobPayload({
			machineId: machine.id,
			session,
			machineKeyId,
			nonce,
			inputFingerprint,
			canarySnapshot,
			requestedCheckIds,
			now,
			expiresAt,
		});
		const job = new Job({
			type: JobType.QUALIFY_MACHINE,
			machineId: machine.id,
			resourceType: ResourceType.MACHINE,
			resourceId: payload.challengeId,
			status: JobStatus.PENDING,
			payload: { qualifyMachine: payload },
			traceContext: null,
		});
		const challenge = new MachineQualificationChallenge();
		Object.assign(challenge, {
			id: payload.challengeId,
			machineId: machine.id,
			machineSessionId: session.id,
			machineSessionGeneration: session.generation,
			machineKeyId,
			jobId: job.id,
			qualificationClass: QUALIFICATION_CLASS,
			requestedCheckIds: payload.requestedCheckIds,
			workLimits: payload.workLimits,
			canarySnapshot: payload.canary.snapshot,
			nonceDigest: hexDigest(nonce),
			requestDigest: canonicalJsonDigest(payload),
			inputFingerprint,
			releaseDigest,
			hypervisorVersion,
			state: MACHINE_QUALIFICATION_STATE.PENDING,
			reasonCode: null,
			issuedAt: now,
			expiresAt,
			consumedAt: null,
			completedAt: null,
			createdAt: now,
		} satisfies Partial<MachineQualificationChallenge>);
		manager.persist([job, challenge]);
		return job;
	}
}

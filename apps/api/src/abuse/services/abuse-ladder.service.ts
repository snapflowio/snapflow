/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { addDays } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { AbuseNoticeKind } from '../../notification/constants/notice.constants';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { activeSuspensionKinds } from '../../organization/queries/organization-suspension.query';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { AbuseEnforcementMode } from '../../settings/enums/abuse-enforcement-mode.enum';
import type { Workload } from '../../workload/entities/workload.entity';
import {
	ABUSE_LADDER,
	ABUSE_SUSPENSION_PROPOSAL,
} from '../constants/abuse.constants';
import {
	ABUSE_AUTOMATION_NOTE,
	AbuseAutomaticStep,
	REPEAT_ABUSE,
} from '../constants/abuse-automation.constants';
import type { MachineAbuseFindingDto } from '../dto/machine-abuse-report.dto';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { AbuseCaseAction } from '../enums/abuse-case-action.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import {
	automaticStepAllowed,
	repeatedAbuse,
	throttledRepeatedly,
} from '../queries/abuse-automation.query';
import { abuseResource } from '../queries/abuse-resource.query';
import { clearedAbuseSuspensions } from '../queries/cleared-abuse-suspension.query';
import { lockOrOpenAbuseCase } from '../queries/open-abuse-case.query';
import {
	automaticStep,
	countedFindings,
	isStoppedCaseStatus,
	keepsCaseActive,
	mergeFindings,
	quietCaseFilter,
	STOPPED_CASE_STATUSES,
	showsAttack,
} from '../utils/abuse-ladder.util';
import { enqueueAbuseCaseNotices } from '../utils/abuse-notices.util';
import { AbuseEnforcementService } from './abuse-enforcement.service';

type ReportedWorkload = Pick<
	Workload,
	'id' | 'organizationId' | 'name' | 'ownerKind' | 'ownerId'
>;

export interface ReleasedCase {
	abuseCase: AbuseCase;
	previousStatus: AbuseCaseStatus;
}

@Injectable()
export class AbuseLadderService {
	private readonly logger = new Logger(AbuseLadderService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly enforcement: AbuseEnforcementService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	async escalate(
		workload: ReportedWorkload,
		machineId: string,
		reported: readonly MachineAbuseFindingDto[],
		mode: AbuseEnforcementMode
	): Promise<void> {
		const abuseCase = await this.entityManager
			.fork()
			.transactional((manager) =>
				this.recordStep(manager, workload, machineId, reported, mode)
			);
		await this.enforce(abuseCase);
	}

	async enforceCase(caseId: string): Promise<void> {
		const abuseCase = await this.entityManager.fork().findOne(AbuseCase, {
			id: caseId,
			status: { $ne: AbuseCaseStatus.RESOLVED },
		});
		if (abuseCase) await this.enforce(abuseCase);
	}

	resolveLocked(
		manager: EntityManager,
		abuseCase: AbuseCase,
		resolvedBy: string | null
	): Promise<ReleasedCase> {
		return markResolved(manager, abuseCase, resolvedBy);
	}

	async releaseQuiet(caseId: string, quietSince: Date): Promise<void> {
		const released = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const quiet = await manager.findOne(
					AbuseCase,
					{ id: caseId, ...quietCaseFilter(quietSince) },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				return quiet && markResolved(manager, quiet, null);
			});
		if (released) await this.liftControls(released);
	}

	async liftClearedSuspensions(limit: number): Promise<void> {
		await this.suspensions.lift(
			await clearedAbuseSuspensions(this.entityManager.fork(), limit),
			OrganizationSuspensionKind.ABUSE
		);
	}

	async liftControls({ abuseCase }: ReleasedCase): Promise<void> {
		await this.enforcement.release(abuseCase);
		if (abuseCase.organizationSuspendedAt !== null) {
			await this.liftSuspensionIfClear(abuseCase.organizationId);
		}
	}

	private async recordStep(
		manager: EntityManager,
		workload: ReportedWorkload,
		machineId: string,
		reported: readonly MachineAbuseFindingDto[],
		mode: AbuseEnforcementMode
	): Promise<AbuseCase> {
		const now = await databaseNow(manager);
		const { abuseCase } = await lockOrOpenAbuseCase(
			manager,
			{
				ownerKind: workload.ownerKind,
				ownerId: workload.ownerId,
				workloadId: workload.id,
				organizationId: workload.organizationId,
				machineId,
			},
			now
		);
		const counted = countedFindings(abuseCase.status, reported);
		abuseCase.workloadId = workload.id;
		abuseCase.machineId = machineId;
		abuseCase.findings = mergeFindings(abuseCase.findings, counted, now);
		if (keepsCaseActive(abuseCase.status, counted)) abuseCase.lastSeenAt = now;
		if (mode === AbuseEnforcementMode.ENFORCE) {
			const step = await this.allowedStep(manager, abuseCase, counted, now);
			if (step === AbuseAutomaticStep.THROTTLE) {
				await this.throttle(manager, abuseCase, now);
			} else if (step === AbuseAutomaticStep.PAUSE) {
				await this.pause(manager, abuseCase, now);
			}
		}
		await manager.flush();
		return abuseCase;
	}

	private async allowedStep(
		manager: EntityManager,
		abuseCase: AbuseCase,
		counted: readonly MachineAbuseFindingDto[],
		now: Date
	): Promise<AbuseAutomaticStep | null> {
		const due = automaticStep(abuseCase, counted, now);
		if (due === null) return null;
		const repeated =
			due === AbuseAutomaticStep.THROTTLE &&
			showsAttack(counted) &&
			(await throttledRepeatedly(manager, abuseCase, now));
		const step = repeated ? AbuseAutomaticStep.PAUSE : due;
		const candidates =
			step === AbuseAutomaticStep.PAUSE &&
			abuseCase.status === AbuseCaseStatus.OBSERVED
				? [step, AbuseAutomaticStep.THROTTLE]
				: [step];
		const subject = {
			organizationId: abuseCase.organizationId,
			machineId: abuseCase.machineId ?? '',
		};
		for (const candidate of candidates) {
			if (await automaticStepAllowed(manager, candidate, subject, now)) {
				return candidate;
			}
			this.logger.warn(
				`Held back the automatic ${candidate} of abuse case ${abuseCase.id}: too many organizations had it in the last day`
			);
		}
		return null;
	}

	private async throttle(
		manager: EntityManager,
		abuseCase: AbuseCase,
		now: Date
	): Promise<void> {
		abuseCase.status = AbuseCaseStatus.THROTTLED;
		abuseCase.throttledAt = now;
		await notifyAutomatic(manager, abuseCase, AbuseNoticeKind.THROTTLED, now);
	}

	private async pause(
		manager: EntityManager,
		abuseCase: AbuseCase,
		now: Date
	): Promise<void> {
		abuseCase.status = AbuseCaseStatus.SUSPENDED;
		abuseCase.suspendedAt = now;
		recordAutomatic(
			manager,
			abuseCase,
			AbuseCaseAction.PAUSE_SANDBOX,
			ABUSE_AUTOMATION_NOTE.PAUSED
		);
		await manager.flush();
		const suspended = await this.actOnRepeatedAbuse(manager, abuseCase, now);
		await notifyAutomatic(
			manager,
			abuseCase,
			suspended ? AbuseNoticeKind.SUSPENDED : AbuseNoticeKind.PAUSED,
			now
		);
	}

	private async actOnRepeatedAbuse(
		manager: EntityManager,
		abuseCase: AbuseCase,
		now: Date
	): Promise<boolean> {
		const { organizationId } = abuseCase;
		const { incidentDays, workloadsToday, hosts } = await repeatedAbuse(
			manager,
			organizationId,
			now
		);
		if (
			incidentDays < REPEAT_ABUSE.suspensionIncidentDays &&
			workloadsToday < REPEAT_ABUSE.suspensionWorkloadsPerDay
		) {
			return false;
		}
		const active = await activeSuspensionKinds(manager, organizationId, now);
		if (active.includes(OrganizationSuspensionKind.ABUSE)) return false;
		if (hosts < REPEAT_ABUSE.suspensionMinimumHosts) {
			abuseCase.status = AbuseCaseStatus.SUSPENSION_PROPOSED;
			abuseCase.proposedAction = ABUSE_SUSPENSION_PROPOSAL.action;
			abuseCase.proposedAt = now;
			return false;
		}
		abuseCase.organizationSuspendedAt = now;
		recordAutomatic(
			manager,
			abuseCase,
			AbuseCaseAction.SUSPEND_ORGANIZATION,
			ABUSE_AUTOMATION_NOTE.SUSPENDED
		);
		await this.suspensions.placeIn(
			manager,
			[organizationId],
			OrganizationSuspensionKind.ABUSE,
			{
				terms: {
					reason: ABUSE_AUTOMATION_NOTE.SUSPENSION_REASON,
					until: addDays(now, REPEAT_ABUSE.suspensionDays),
					cleanupGracePeriodHours:
						ABUSE_LADDER.suspensionCleanupGracePeriodHours,
				},
			}
		);
		return true;
	}

	private async enforce(abuseCase: AbuseCase): Promise<void> {
		await this.enforcement.enforce(abuseCase);
		if (isStoppedCaseStatus(abuseCase.status) && abuseCase.pausedAt === null) {
			await this.stampPaused(abuseCase.id);
		}
	}

	private async stampPaused(caseId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			await manager.nativeUpdate(
				AbuseCase,
				{
					id: caseId,
					status: { $in: [...STOPPED_CASE_STATUSES] },
					pausedAt: null,
				},
				{ pausedAt: now }
			);
		});
	}

	private async liftSuspensionIfClear(organizationId: string): Promise<void> {
		const stillSuspended = await this.entityManager.fork().count(AbuseCase, {
			organizationId,
			status: { $ne: AbuseCaseStatus.RESOLVED },
			organizationSuspendedAt: { $ne: null },
		});
		if (stillSuspended > 0) return;
		await this.suspensions.lift(
			[organizationId],
			OrganizationSuspensionKind.ABUSE
		);
	}
}

function recordAutomatic(
	manager: EntityManager,
	abuseCase: AbuseCase,
	action: AbuseCaseAction,
	note: string
): void {
	manager.create(AbuseCaseActionRecord, {
		abuseCaseId: abuseCase.id,
		action,
		actorId: null,
		note,
	});
}

async function notifyAutomatic(
	manager: EntityManager,
	abuseCase: AbuseCase,
	kind: AbuseNoticeKind,
	now: Date
): Promise<void> {
	abuseCase.notifiedAt = now;
	await enqueueAbuseCaseNotices(
		manager,
		abuseCase,
		await abuseResource(manager, abuseCase),
		{ kind, category: null, observedAt: now, automated: true }
	);
}

async function markResolved(
	manager: EntityManager,
	abuseCase: AbuseCase,
	resolvedBy: string | null
): Promise<ReleasedCase> {
	const previousStatus = abuseCase.status;
	abuseCase.status = AbuseCaseStatus.RESOLVED;
	abuseCase.resolvedAt = await databaseNow(manager);
	abuseCase.resolvedBy = resolvedBy;
	await manager.flush();
	return { abuseCase, previousStatus };
}

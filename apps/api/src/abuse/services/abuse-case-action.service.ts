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
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import type { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { ACTIVE_BACKEND_STATES } from '../../networking/constants/exposure.constants';
import { ExposureBackend } from '../../networking/entities/exposure-backend.entity';
import { NetworkControlVersionService } from '../../networking/services/network-control-version.service';
import { AbuseNoticeKind } from '../../notification/constants/notice.constants';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { ABUSE_LADDER, AbuseErrorCode } from '../constants/abuse.constants';
import { AbuseReportErrorCode } from '../constants/abuse-report.constants';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseCaseAction } from '../enums/abuse-case-action.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { abuseResource } from '../queries/abuse-resource.query';
import {
	type AbuseCaseOwner,
	type AbuseCaseSubject,
	lockOrOpenAbuseCase,
} from '../queries/open-abuse-case.query';
import { enqueueAbuseCaseNotices } from '../utils/abuse-notices.util';
import { AbuseEnforcementService } from './abuse-enforcement.service';
import { AbuseEvidenceService } from './abuse-evidence.service';
import { AbuseLadderService, type ReleasedCase } from './abuse-ladder.service';

const ACTION_NOTICE: Readonly<
	Partial<Record<AbuseCaseAction, AbuseNoticeKind>>
> = {
	[AbuseCaseAction.DISABLE_PREVIEW]: AbuseNoticeKind.PREVIEW_DISABLED,
	[AbuseCaseAction.TIGHTEN_CAPS]: AbuseNoticeKind.CAPS_TIGHTENED,
	[AbuseCaseAction.BLOCK_EGRESS]: AbuseNoticeKind.EGRESS_BLOCKED,
	[AbuseCaseAction.PAUSE_SANDBOX]: AbuseNoticeKind.PAUSED,
	[AbuseCaseAction.TERMINATE_SANDBOX]: AbuseNoticeKind.TERMINATED,
	[AbuseCaseAction.SUSPEND_ORGANIZATION]: AbuseNoticeKind.SUSPENDED,
};

const DESTRUCTIVE_ACTIONS: ReadonlySet<AbuseCaseAction> = new Set([
	AbuseCaseAction.PAUSE_SANDBOX,
	AbuseCaseAction.TERMINATE_SANDBOX,
]);

const ACTION_STAMP = {
	[AbuseCaseAction.DISABLE_PREVIEW]: 'previewDisabledAt',
	[AbuseCaseAction.TIGHTEN_CAPS]: 'capsTightenedAt',
	[AbuseCaseAction.BLOCK_EGRESS]: 'egressBlockedAt',
	[AbuseCaseAction.PAUSE_SANDBOX]: 'pausedAt',
	[AbuseCaseAction.TERMINATE_SANDBOX]: 'terminatedAt',
	[AbuseCaseAction.SUSPEND_ORGANIZATION]: 'organizationSuspendedAt',
	[AbuseCaseAction.REFER]: 'referredAt',
} as const satisfies Record<AbuseCaseAction, keyof AbuseCase>;

export interface ActionSource {
	actorId: string | null;
	note: string | null;
}

@Injectable()
export class AbuseCaseActionService {
	private readonly logger = new Logger(AbuseCaseActionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly ladder: AbuseLadderService,
		private readonly evidence: AbuseEvidenceService,
		private readonly versions: NetworkControlVersionService,
		private readonly enforcement: AbuseEnforcementService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	async openForReport(
		manager: EntityManager,
		subject: AbuseCaseSubject,
		category: AbuseReportCategory,
		now: Date
	): Promise<AbuseCase> {
		const { abuseCase, opened } = await lockOrOpenAbuseCase(
			manager,
			subject,
			now
		);
		abuseCase.manual = true;
		if (!opened) {
			return abuseCase;
		}
		await manager.flush();
		await enqueueAbuseCaseNotices(
			manager,
			abuseCase,
			await abuseResource(manager, abuseCase),
			{
				kind: AbuseNoticeKind.CASE_OPENED,
				category,
				observedAt: now,
				automated: false,
			}
		);
		return abuseCase;
	}

	async apply(
		caseId: string,
		action: AbuseCaseAction,
		actorId: string | null,
		note: string | null
	): Promise<AbuseCase> {
		if (action === AbuseCaseAction.REFER) {
			return this.entityManager
				.fork()
				.transactional((manager) =>
					this.refer(manager, caseId, { actorId, note })
				);
		}
		const before = await this.openCase(this.entityManager.fork(), caseId);
		if (DESTRUCTIVE_ACTIONS.has(action)) {
			await this.evidence.capture(caseId, await this.evidenceWorkload(before), {
				page: null,
				restricted: await this.restricted(caseId),
			});
		}
		const abuseCase = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const locked = await this.openCase(
					manager,
					caseId,
					LockMode.PESSIMISTIC_WRITE
				);
				await this.record(
					manager,
					locked,
					action,
					{ actorId, note },
					await databaseNow(manager)
				);
				return locked;
			});
		await this.enforcement
			.enforce(abuseCase)
			.catch((error: unknown) =>
				this.logger.warn(
					`Abuse case ${caseId} is not fully enforced yet; the enforcement job retries it: ${errorMessage(error)}`
				)
			);
		return abuseCase;
	}

	async refer(
		manager: EntityManager,
		caseId: string,
		source: ActionSource
	): Promise<AbuseCase> {
		const abuseCase = await this.findCase(
			manager,
			caseId,
			LockMode.PESSIMISTIC_WRITE
		);
		await this.record(
			manager,
			abuseCase,
			AbuseCaseAction.REFER,
			source,
			await databaseNow(manager)
		);
		return abuseCase;
	}

	async record(
		manager: EntityManager,
		abuseCase: AbuseCase,
		action: AbuseCaseAction,
		{ actorId, note }: ActionSource,
		now: Date
	): Promise<void> {
		abuseCase.manual = true;
		abuseCase.lastSeenAt = now;
		abuseCase[ACTION_STAMP[action]] ??= now;
		if (
			abuseCase.status === AbuseCaseStatus.SUSPENSION_PROPOSED &&
			abuseCase.proposedAction === action
		) {
			abuseCase.status = AbuseCaseStatus.SUSPENDED;
			abuseCase.suspendedAt = now;
			abuseCase.reviewedBy = actorId;
			abuseCase.reviewedAt = now;
		}
		manager.create(AbuseCaseActionRecord, {
			abuseCaseId: abuseCase.id,
			action,
			actorId,
			note,
		});
		await manager.flush();
		if (action === AbuseCaseAction.SUSPEND_ORGANIZATION) {
			await this.suspensions.place(
				[abuseCase.organizationId],
				OrganizationSuspensionKind.ABUSE,
				{
					terms: {
						cleanupGracePeriodHours:
							ABUSE_LADDER.suspensionCleanupGracePeriodHours,
					},
				}
			);
		}
		if (action === AbuseCaseAction.DISABLE_PREVIEW) {
			await this.bumpEdges(manager, abuseCase, now);
		}
		const kind = ACTION_NOTICE[action];
		if (kind) {
			await this.notify(manager, abuseCase, kind, now, actorId === null);
		}
	}

	async resolve(caseId: string, actorId: string | null): Promise<AbuseCase> {
		const released = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const found = await this.findCase(
					manager,
					caseId,
					LockMode.PESSIMISTIC_WRITE
				);
				if (found.status === AbuseCaseStatus.RESOLVED) {
					throw new ConflictException(
						apiError(
							AbuseErrorCode.CASE_RESOLVED,
							'The abuse case is already resolved.'
						)
					);
				}
				return this.resolveLocked(manager, found, actorId);
			});
		await this.liftControls(released);
		return released.abuseCase;
	}

	async resolveLocked(
		manager: EntityManager,
		abuseCase: AbuseCase,
		actorId: string | null
	): Promise<ReleasedCase> {
		const released = await this.ladder.resolveLocked(
			manager,
			abuseCase,
			actorId
		);
		const now = await databaseNow(manager);
		if (abuseCase.previewDisabledAt !== null) {
			await this.bumpEdges(manager, abuseCase, now);
		}
		if (abuseCase.manual) {
			await this.notify(manager, abuseCase, AbuseNoticeKind.RESOLVED, now);
		}
		return released;
	}

	async liftControls(released: ReleasedCase): Promise<void> {
		await this.ladder
			.liftControls(released)
			.catch((error: unknown) =>
				this.logger.warn(
					`The controls of resolved abuse case ${released.abuseCase.id} are not lifted yet; the release job retries it: ${errorMessage(error)}`
				)
			);
	}

	async refreshEdges(owner: AbuseCaseOwner): Promise<void> {
		await this.entityManager
			.fork()
			.transactional(async (manager) =>
				this.bumpEdges(manager, owner, await databaseNow(manager))
			);
	}

	private async bumpEdges(
		manager: EntityManager,
		owner: AbuseCaseOwner,
		now: Date
	): Promise<void> {
		const workloads = await this.enforcement.liveWorkloads(owner, manager);
		const backends = await manager.find(
			ExposureBackend,
			{
				workloadId: { $in: workloads.map(({ id }) => id) },
				state: { $in: ACTIVE_BACKEND_STATES },
			},
			{ fields: ['edgeId'] }
		);
		await this.versions.bumpEdges(
			manager,
			new Set(backends.map((backend) => backend.edgeId)),
			now
		);
	}

	private async evidenceWorkload(abuseCase: AbuseCase): Promise<string> {
		const live = (await this.enforcement.liveWorkloads(abuseCase)).map(
			({ id }) => id
		);
		return live.includes(abuseCase.workloadId)
			? abuseCase.workloadId
			: (live[0] ?? abuseCase.workloadId);
	}

	private async notify(
		manager: EntityManager,
		abuseCase: AbuseCase,
		kind: AbuseNoticeKind,
		now: Date,
		automated = false
	): Promise<void> {
		await enqueueAbuseCaseNotices(
			manager,
			abuseCase,
			await abuseResource(manager, abuseCase),
			{
				kind,
				category: await this.category(manager, abuseCase.id),
				observedAt: now,
				automated,
			}
		);
	}

	private async findCase(
		manager: EntityManager,
		caseId: string,
		lockMode?: LockMode
	): Promise<AbuseCase> {
		const abuseCase = await manager.findOne(
			AbuseCase,
			{ id: caseId },
			{ lockMode }
		);
		if (!abuseCase) {
			throw new NotFoundException(
				apiError(
					AbuseErrorCode.CASE_NOT_FOUND,
					'The abuse case does not exist.'
				)
			);
		}
		return abuseCase;
	}

	private async openCase(
		manager: EntityManager,
		caseId: string,
		lockMode?: LockMode
	): Promise<AbuseCase> {
		const abuseCase = await this.findCase(manager, caseId, lockMode);
		if (abuseCase.status === AbuseCaseStatus.RESOLVED) {
			throw new ConflictException(
				apiError(
					AbuseReportErrorCode.ACTION_INVALID,
					'The abuse case is resolved; open a new case to act again.'
				)
			);
		}
		return abuseCase;
	}

	private async category(
		manager: EntityManager,
		caseId: string
	): Promise<AbuseReportCategory | null> {
		const report = await manager.findOne(
			AbuseReport,
			{ abuseCaseId: caseId },
			{ fields: ['category'], orderBy: { createdAt: 'ASC' } }
		);
		return report?.category ?? null;
	}

	private async restricted(caseId: string): Promise<boolean> {
		const restricted = await this.entityManager
			.fork()
			.count(AbuseReport, { abuseCaseId: caseId, restricted: true });
		return restricted > 0;
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { apiError } from '../../common/utils/error/api-error.util';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { EmailService } from '../../infra/email/services/email.service';
import {
	AbuseNoticeEvents,
	AbuseNoticeKind,
} from '../../notification/constants/notice.constants';
import { CounterNoticeForwardEvent } from '../../notification/events/counter-notice-forward.event';
import { enqueueCounterNoticeForward } from '../../notification/utils/notice-outbox.util';
import { AbuseErrorCode } from '../constants/abuse.constants';
import {
	AbuseReportErrorCode,
	APPEALABLE_REPORT_STATUSES,
} from '../constants/abuse-report.constants';
import {
	type AbuseAppealDto,
	toAbuseAppealActionDto,
} from '../dto/abuse-appeal.dto';
import {
	type DecideAbuseAppealDto,
	toAbuseAppealOutcomeDto,
} from '../dto/abuse-appeal-record.dto';
import { toAbuseFindingDtos } from '../dto/abuse-case.dto';
import type { AppealAbuseDecisionDto } from '../dto/abuse-report-intake.dto';
import { AbuseAppeal } from '../entities/abuse-appeal.entity';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseAppealDecision } from '../enums/abuse-appeal-decision.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';
import { abuseResource } from '../queries/abuse-resource.query';
import { enqueueAbuseCaseNotices } from '../utils/abuse-notices.util';
import {
	ReporterEmailStage,
	reporterCounterNoticeCopy,
} from '../utils/abuse-reporter-copy.util';
import { resumeAvailableAt } from '../utils/abuse-resume.util';
import { forwardedCounterNotice } from '../utils/dmca-restoration.util';
import { AbuseCaseActionService } from './abuse-case-action.service';

const APPEALABLE_STATUS_SET: ReadonlySet<AbuseReportStatus> = new Set(
	APPEALABLE_REPORT_STATUSES
);

const ORGANIZATION_ACTION_STAMPS = [
	'throttledAt',
	'previewDisabledAt',
	'capsTightenedAt',
	'egressBlockedAt',
	'pausedAt',
	'terminatedAt',
	'organizationSuspendedAt',
	'proposedAt',
] as const satisfies readonly (keyof AbuseCase)[];

function canAppeal(abuseCase: AbuseCase, openAppeal: AbuseAppeal | undefined) {
	return (
		abuseCase.status !== AbuseCaseStatus.RESOLVED &&
		openAppeal === undefined &&
		ORGANIZATION_ACTION_STAMPS.some((stamp) => abuseCase[stamp] !== null)
	);
}

function awaitsCounterNotice(report: AbuseReport): boolean {
	return (
		report.category === AbuseReportCategory.COPYRIGHT &&
		APPEALABLE_STATUS_SET.has(report.status)
	);
}

function caseNotFound(): NotFoundException {
	return new NotFoundException(
		apiError(AbuseErrorCode.CASE_NOT_FOUND, 'The abuse case does not exist.')
	);
}

@Injectable()
export class AbuseAppealService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly email: EmailService,
		private readonly actions: AbuseCaseActionService
	) {}

	async summary(
		caseId: string,
		organizationId: string
	): Promise<AbuseAppealDto> {
		const manager = this.entityManager.fork();
		const abuseCase = await this.organizationCase(
			manager,
			caseId,
			organizationId
		);
		const [resource, resumeAt, reports, actions, appeals] = await Promise.all([
			abuseResource(this.entityManager.fork(), abuseCase),
			resumeAvailableAt(this.entityManager.fork(), abuseCase),
			manager.find(AbuseReport, { abuseCaseId: caseId }),
			manager.find(
				AbuseCaseActionRecord,
				{ abuseCaseId: caseId },
				{ orderBy: { createdAt: QueryOrder.ASC } }
			),
			manager.find(
				AbuseAppeal,
				{ abuseCaseId: caseId },
				{ orderBy: { submittedAt: QueryOrder.DESC } }
			),
		]);
		const [latestAppeal] = appeals;
		return {
			caseId: abuseCase.id,
			resource,
			categories: [...new Set(reports.map((report) => report.category))],
			findings: toAbuseFindingDtos(abuseCase.findings),
			firstSeenAt: abuseCase.firstSeenAt.toISOString(),
			throttledAt: toIsoStringOrNull(abuseCase.throttledAt),
			resumeAvailableAt: toIsoStringOrNull(resumeAt),
			actions: actions.map(toAbuseAppealActionDto),
			appealable: canAppeal(
				abuseCase,
				appeals.find((appeal) => appeal.decidedAt === null)
			),
			counterNoticeRequired: reports.some(awaitsCounterNotice),
			appeal: latestAppeal ? toAbuseAppealOutcomeDto(latestAppeal) : null,
			resolvedAt: toIsoStringOrNull(abuseCase.resolvedAt),
		};
	}

	async appeal(
		caseId: string,
		organizationId: string,
		submittedBy: string,
		{ appeal, counterNotice }: AppealAbuseDecisionDto
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const abuseCase = await this.organizationCase(
				manager,
				caseId,
				organizationId,
				LockMode.PESSIMISTIC_WRITE
			);
			const [openAppeal, reports] = await Promise.all([
				manager.findOne(AbuseAppeal, { abuseCaseId: caseId, decidedAt: null }),
				manager.find(
					AbuseReport,
					{
						abuseCaseId: caseId,
						category: AbuseReportCategory.COPYRIGHT,
						status: { $in: APPEALABLE_REPORT_STATUSES },
					},
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				),
			]);
			if (!canAppeal(abuseCase, openAppeal ?? undefined)) {
				throw new ConflictException(
					apiError(
						AbuseReportErrorCode.APPEAL_NOT_ALLOWED,
						'This case cannot be appealed. Contact support if you need help.'
					)
				);
			}
			if (!counterNotice && reports.length > 0) {
				throw new BadRequestException(
					apiError(
						AbuseReportErrorCode.COUNTER_NOTICE_REQUIRED,
						'Copyright takedowns can only be appealed with a complete DMCA counter-notice.'
					)
				);
			}
			manager.create(AbuseAppeal, {
				abuseCaseId: caseId,
				organizationId,
				submittedBy,
				text: appeal,
			});
			const now = await databaseNow(manager);
			for (const report of counterNotice ? reports : []) {
				report.status = AbuseReportStatus.APPEALED;
				report.counterNotice = counterNotice ?? null;
				report.counterNoticeReceivedAt = now;
				if (report.reporterEmail) {
					await enqueueCounterNoticeForward(
						manager,
						new CounterNoticeForwardEvent(organizationId, report.id)
					);
				}
			}
			await manager.flush();
		});
	}

	async resume(caseId: string, organizationId: string): Promise<void> {
		const released = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const abuseCase = await this.organizationCase(
					manager,
					caseId,
					organizationId,
					LockMode.PESSIMISTIC_WRITE
				);
				const availableAt = await resumeAvailableAt(manager, abuseCase);
				if (!availableAt || availableAt > (await databaseNow(manager))) {
					throw new ConflictException(
						apiError(
							AbuseErrorCode.RESUME_NOT_ALLOWED,
							availableAt
								? `This workload can be released from ${availableAt.toUTCString()}. Appeal if the detection is wrong.`
								: 'This case cannot be closed by you. Appeal the decision instead.'
						)
					);
				}
				return this.actions.resolveLocked(manager, abuseCase, null);
			});
		await this.actions.liftControls(released);
	}

	async decide(
		caseId: string,
		appealId: string,
		{ decision, reason }: DecideAbuseAppealDto,
		reviewerId: string
	): Promise<AbuseAppeal> {
		const decided = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const abuseCase = await manager.findOne(
					AbuseCase,
					{ id: caseId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!abuseCase) throw caseNotFound();
				const appeal = await manager.findOne(
					AbuseAppeal,
					{ id: appealId, abuseCaseId: caseId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!appeal) {
					throw new NotFoundException(
						apiError(
							AbuseErrorCode.APPEAL_NOT_FOUND,
							'The appeal does not exist.'
						)
					);
				}
				if (appeal.decidedAt !== null) {
					throw new ConflictException(
						apiError(
							AbuseErrorCode.APPEAL_DECIDED,
							'The appeal is already decided.'
						)
					);
				}
				if ((await this.involvedPeople(manager, abuseCase)).has(reviewerId)) {
					throw new ConflictException(
						apiError(
							AbuseErrorCode.APPEAL_REVIEWER_INVOLVED,
							'A person who was not involved in the decision must review the appeal.'
						)
					);
				}
				const now = await databaseNow(manager);
				appeal.decision = decision;
				appeal.decidedBy = reviewerId;
				appeal.decidedAt = now;
				appeal.decisionReason = reason;
				if (decision === AbuseAppealDecision.GRANTED) {
					abuseCase.manual = true;
				} else {
					await this.noticeRejection(manager, abuseCase, appeal, now);
				}
				const released =
					decision === AbuseAppealDecision.GRANTED &&
					abuseCase.status !== AbuseCaseStatus.RESOLVED
						? await this.actions.resolveLocked(manager, abuseCase, reviewerId)
						: null;
				await manager.flush();
				return { appeal, released };
			});
		if (decided.released) await this.actions.liftControls(decided.released);
		return decided.appeal;
	}

	@OnAsyncEvent({ event: AbuseNoticeEvents.FORWARD_COUNTER_NOTICE })
	@IsolatedEntityManagerContext()
	async forwardCounterNotice({
		reportId,
	}: CounterNoticeForwardEvent): Promise<void> {
		const report = await this.entityManager.findOne(AbuseReport, {
			id: reportId,
		});
		if (
			!report?.reporterEmail ||
			!report.counterNotice ||
			!report.counterNoticeReceivedAt ||
			report.counterNoticeForwardedAt
		) {
			return;
		}
		const forwarded = forwardedCounterNotice(
			report.counterNoticeReceivedAt,
			await databaseNow(this.entityManager)
		);
		await this.email.sendAbuseReportUpdate({
			reportId: report.id,
			stage: `${ReporterEmailStage.COUNTER_NOTICE}:${forwarded.restoreAfter.getTime()}`,
			recipient: report.reporterEmail,
			...reporterCounterNoticeCopy(
				report,
				report.counterNotice,
				forwarded.restoreAfter
			),
		});
		await this.entityManager.nativeUpdate(
			AbuseReport,
			{ id: report.id, counterNoticeForwardedAt: null },
			forwarded
		);
	}

	private async organizationCase(
		manager: EntityManager,
		caseId: string,
		organizationId: string,
		lockMode?: LockMode
	): Promise<AbuseCase> {
		const abuseCase = await manager.findOne(
			AbuseCase,
			{ id: caseId, organizationId },
			{ lockMode }
		);
		if (!abuseCase) throw caseNotFound();
		return abuseCase;
	}

	private async involvedPeople(
		manager: EntityManager,
		abuseCase: AbuseCase
	): Promise<ReadonlySet<string>> {
		const [actions, reports] = await Promise.all([
			manager.find(
				AbuseCaseActionRecord,
				{ abuseCaseId: abuseCase.id },
				{ fields: ['actorId'] }
			),
			manager.find(
				AbuseReport,
				{ abuseCaseId: abuseCase.id },
				{ fields: ['decidedBy'] }
			),
		]);
		return new Set(
			[
				abuseCase.reviewedBy,
				...actions.map(({ actorId }) => actorId),
				...reports.map(({ decidedBy }) => decidedBy),
			].filter((userId): userId is string => userId !== null)
		);
	}

	private async noticeRejection(
		manager: EntityManager,
		abuseCase: AbuseCase,
		appeal: AbuseAppeal,
		now: Date
	): Promise<void> {
		const report = await manager.findOne(
			AbuseReport,
			{ abuseCaseId: abuseCase.id },
			{ fields: ['category'], orderBy: { createdAt: QueryOrder.ASC } }
		);
		await enqueueAbuseCaseNotices(
			manager,
			abuseCase,
			await abuseResource(manager, abuseCase),
			{
				kind: AbuseNoticeKind.APPEAL_REJECTED,
				category: report?.category ?? null,
				observedAt: now,
				automated: false,
				occurrence: appeal.id,
			}
		);
	}
}

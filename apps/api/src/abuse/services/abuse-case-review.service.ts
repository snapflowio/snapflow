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
import { apiError } from '../../common/utils/error/api-error.util';
import { addSeconds, toIsoStringOrNull } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import {
	AbuseErrorCode,
	REPEAT_INFRINGER_POLICY,
} from '../constants/abuse.constants';
import { ABUSE_EVIDENCE_RETENTION } from '../constants/abuse-report.constants';
import { toAbuseAppealRecordDto } from '../dto/abuse-appeal-record.dto';
import {
	type AbuseCaseDto,
	type AdminAbuseCaseDetailDto,
	type RecordNcmecReportDto,
	type ReviewAbuseProposalDto,
	toAbuseCaseDto,
} from '../dto/abuse-case.dto';
import { AbuseAppeal } from '../entities/abuse-appeal.entity';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseEvidence } from '../entities/abuse-evidence.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import type { AbuseCaseAction } from '../enums/abuse-case-action.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { AbuseProposalDecision } from '../enums/abuse-proposal-decision.enum';
import { upheldCopyrightNotices } from '../queries/repeat-infringer.query';
import { AbuseCaseActionService } from './abuse-case-action.service';

interface PendingProposal {
	abuseCase: AbuseCase;
	action: AbuseCaseAction;
}

async function findCase(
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
			apiError(AbuseErrorCode.CASE_NOT_FOUND, 'The abuse case does not exist.')
		);
	}
	return abuseCase;
}

async function pendingProposal(
	manager: EntityManager,
	caseId: string,
	lockMode?: LockMode
): Promise<PendingProposal> {
	const abuseCase = await findCase(manager, caseId, lockMode);
	if (
		abuseCase.status !== AbuseCaseStatus.SUSPENSION_PROPOSED ||
		abuseCase.proposedAction === null
	) {
		throw new ConflictException(
			apiError(
				AbuseErrorCode.PROPOSAL_NOT_PENDING,
				'The abuse case has no proposal waiting for review.'
			)
		);
	}
	return { abuseCase, action: abuseCase.proposedAction };
}

@Injectable()
export class AbuseCaseReviewService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly actions: AbuseCaseActionService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	async detail(caseId: string): Promise<AdminAbuseCaseDetailDto> {
		const manager = this.entityManager.fork();
		const abuseCase = await findCase(manager, caseId);
		const [reports, appeals, latestEvidence, upheld] = await Promise.all([
			manager.find(
				AbuseReport,
				{ abuseCaseId: caseId },
				{ fields: ['category'] }
			),
			manager.find(
				AbuseAppeal,
				{ abuseCaseId: caseId },
				{ orderBy: { submittedAt: QueryOrder.DESC } }
			),
			manager.findOne(
				AbuseEvidence,
				{ abuseCaseId: caseId },
				{ fields: ['retainUntil'], orderBy: { retainUntil: QueryOrder.DESC } }
			),
			upheldCopyrightNotices(manager, abuseCase.organizationId),
		]);
		return {
			abuseCase: toAbuseCaseDto(abuseCase),
			categories: [...new Set(reports.map(({ category }) => category))],
			repeatInfringer: {
				upheldCopyrightNotices: upheld,
				threshold: REPEAT_INFRINGER_POLICY.upheldNoticeThreshold,
				flagged: upheld >= REPEAT_INFRINGER_POLICY.upheldNoticeThreshold,
			},
			evidenceRetainUntil: toIsoStringOrNull(latestEvidence?.retainUntil),
			appeals: appeals.map(toAbuseAppealRecordDto),
		};
	}

	async reviewProposal(
		caseId: string,
		{ decision, note }: ReviewAbuseProposalDto,
		reviewerId: string
	): Promise<AbuseCaseDto> {
		if (decision === AbuseProposalDecision.CONFIRMED) {
			const { action } = await pendingProposal(
				this.entityManager.fork(),
				caseId
			);
			return toAbuseCaseDto(
				await this.actions.apply(caseId, action, reviewerId, note ?? null)
			);
		}
		const rejected = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const { abuseCase } = await pendingProposal(
					manager,
					caseId,
					LockMode.PESSIMISTIC_WRITE
				);
				const now = await databaseNow(manager);
				abuseCase.status = AbuseCaseStatus.SUSPENDED;
				abuseCase.reviewedBy = reviewerId;
				abuseCase.reviewedAt = now;
				await manager.flush();
				return abuseCase;
			});
		return toAbuseCaseDto(rejected);
	}

	recordNcmecReport(
		caseId: string,
		{ reportId, reportedAt }: RecordNcmecReportDto
	): Promise<AbuseCaseDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const abuseCase = await findCase(
				manager,
				caseId,
				LockMode.PESSIMISTIC_WRITE
			);
			const csamReports = await manager.count(AbuseReport, {
				abuseCaseId: caseId,
				category: AbuseReportCategory.CSAM,
			});
			if (csamReports === 0) {
				throw new ConflictException(
					apiError(
						AbuseErrorCode.NCMEC_REPORT_INVALID,
						'Only a case with a CSAM report is reported to NCMEC.'
					)
				);
			}
			const reported = new Date(reportedAt);
			if (reported > (await databaseNow(manager))) {
				throw new BadRequestException(
					apiError(
						AbuseErrorCode.NCMEC_REPORT_INVALID,
						'The NCMEC report date cannot be in the future.'
					)
				);
			}
			abuseCase.ncmecReportId = reportId;
			abuseCase.ncmecReportedAt = reported;
			const keepUntil = addSeconds(
				reported,
				ABUSE_EVIDENCE_RETENTION.restrictedSeconds
			);
			await manager.nativeUpdate(
				AbuseEvidence,
				{ abuseCaseId: caseId, retainUntil: { $lt: keepUntil } },
				{ retainUntil: keepUntil }
			);
			await manager.flush();
			return toAbuseCaseDto(abuseCase);
		});
	}

	async terminateRepeatInfringer(caseId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const { organizationId } = await findCase(manager, caseId);
		const upheld = await upheldCopyrightNotices(manager, organizationId);
		if (upheld < REPEAT_INFRINGER_POLICY.upheldNoticeThreshold) {
			throw new ConflictException(
				apiError(
					AbuseErrorCode.REPEAT_INFRINGER_NOT_FLAGGED,
					`The organization has ${upheld} upheld copyright notices in the last ${REPEAT_INFRINGER_POLICY.windowMonths} months; termination needs ${REPEAT_INFRINGER_POLICY.upheldNoticeThreshold}.`
				)
			);
		}
		await this.suspensions.suspend(organizationId, {
			reason: REPEAT_INFRINGER_POLICY.terminationReason,
		});
	}
}

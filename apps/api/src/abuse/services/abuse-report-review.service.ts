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
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { EmailService } from '../../infra/email/services/email.service';
import { User } from '../../user/entities/user.entity';
import {
	type AbuseReportDecision,
	AbuseReportErrorCode,
	DECIDED_REPORT_STATUSES,
} from '../constants/abuse-report.constants';
import { toAbuseCaseDto } from '../dto/abuse-case.dto';
import {
	type AbuseReportDetailDto,
	type AbuseReportDto,
	type AbuseReportListQueryDto,
	toAbuseCaseActionRecordDto,
	toAbuseEvidenceDto,
	toAbuseReportDto,
} from '../dto/abuse-report.dto';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../entities/abuse-case-action.entity';
import { AbuseEvidence } from '../entities/abuse-evidence.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';
import { evidenceIdsWithPayload } from '../utils/abuse-evidence.util';
import {
	ReporterEmailStage,
	reporterDecisionCopy,
} from '../utils/abuse-reporter-copy.util';
import {
	AbuseCaseActionService,
	type ActionSource,
} from './abuse-case-action.service';

@Injectable()
export class AbuseReportReviewService {
	private readonly logger = new Logger(AbuseReportReviewService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly actions: AbuseCaseActionService,
		private readonly email: EmailService
	) {}

	async list(
		query: AbuseReportListQueryDto,
		viewerId: string
	): Promise<CursorPage<AbuseReportDto>> {
		const restrictedAccess = await this.restrictedAccess(
			this.entityManager,
			viewerId
		);
		const page = await findCursorPage(this.entityManager, AbuseReport, {
			where: query.status ? { status: query.status } : {},
			orderBy: { dueAt: QueryOrder.ASC, id: QueryOrder.ASC },
			limit: query.limit,
			cursor: query.cursor,
		});
		return {
			...page,
			items: page.items.map((report) =>
				toAbuseReportDto(report, restrictedAccess)
			),
		};
	}

	async detail(
		reportId: string,
		viewerId: string
	): Promise<AbuseReportDetailDto> {
		const manager = this.entityManager.fork();
		const [report, restrictedAccess] = await Promise.all([
			this.report(manager, reportId),
			this.restrictedAccess(manager, viewerId),
		]);
		if (!report.abuseCaseId) {
			return {
				report: toAbuseReportDto(report, restrictedAccess),
				abuseCase: null,
				evidence: [],
				actions: [],
			};
		}
		const [abuseCase, evidence, actions] = await Promise.all([
			manager.findOne(AbuseCase, { id: report.abuseCaseId }),
			manager.find(
				AbuseEvidence,
				{ abuseCaseId: report.abuseCaseId },
				{
					fields: ['id', 'kind', 'restricted', 'retainUntil', 'createdAt'],
					orderBy: { createdAt: QueryOrder.ASC },
					disableIdentityMap: true,
				}
			),
			manager.find(
				AbuseCaseActionRecord,
				{ abuseCaseId: report.abuseCaseId },
				{ orderBy: { createdAt: QueryOrder.ASC } }
			),
		]);
		const payloads = new Map(
			(
				await manager.find(
					AbuseEvidence,
					{ id: { $in: evidenceIdsWithPayload(evidence) } },
					{ fields: ['id', 'payload'], disableIdentityMap: true }
				)
			).map(({ id, payload }) => [id, payload])
		);
		return {
			report: toAbuseReportDto(report, restrictedAccess),
			abuseCase: abuseCase ? toAbuseCaseDto(abuseCase) : null,
			evidence: evidence.map((item) =>
				toAbuseEvidenceDto(item, payloads.get(item.id), restrictedAccess)
			),
			actions: actions.map(toAbuseCaseActionRecordDto),
		};
	}

	async decide(
		reportId: string,
		decision: AbuseReportDecision,
		note: string | null,
		actorId: string
	): Promise<AbuseReportDto> {
		const report = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				if (decision === AbuseReportStatus.REFERRED) {
					await this.referCase(manager, reportId, { actorId, note });
				}
				const found = await this.report(
					manager,
					reportId,
					LockMode.PESSIMISTIC_WRITE
				);
				if (DECIDED_REPORT_STATUSES.has(found.status)) {
					throw new ConflictException(
						apiError(
							AbuseReportErrorCode.ALREADY_DECIDED,
							'Someone already decided this report. Read it again to see the decision.'
						)
					);
				}
				found.status = decision;
				found.decidedAt = await databaseNow(manager);
				found.decidedBy = actorId;
				found.decisionNote = note;
				return found;
			});
		await this.informReporter(report, decision);
		return toAbuseReportDto(
			report,
			await this.restrictedAccess(this.entityManager, actorId)
		);
	}

	async informReporter(
		report: AbuseReport,
		decision: AbuseReportDecision
	): Promise<void> {
		if (!report.reporterEmail) return;
		try {
			await this.email.sendAbuseReportUpdate({
				reportId: report.id,
				stage: `${ReporterEmailStage.DECIDED}:${decision}`,
				recipient: report.reporterEmail,
				...reporterDecisionCopy(report, decision),
			});
		} catch (error) {
			this.logger.warn(
				`Could not tell the reporter about abuse report ${report.id}: ${errorMessage(error)}`
			);
		}
	}

	private async referCase(
		manager: EntityManager,
		reportId: string,
		source: ActionSource
	): Promise<void> {
		const report = await manager.findOne(
			AbuseReport,
			{ id: reportId },
			{ fields: ['abuseCaseId'], disableIdentityMap: true }
		);
		if (report?.abuseCaseId) {
			await this.actions.refer(manager, report.abuseCaseId, source);
		}
	}

	private async restrictedAccess(
		manager: EntityManager,
		userId: string
	): Promise<boolean> {
		const viewer = await manager.findOne(
			User,
			{ id: userId },
			{ fields: ['restrictedEvidenceAccess'] }
		);
		return viewer?.restrictedEvidenceAccess ?? false;
	}

	private async report(
		manager: EntityManager,
		reportId: string,
		lockMode?: LockMode
	): Promise<AbuseReport> {
		const report = await manager.findOne(
			AbuseReport,
			{ id: reportId },
			{ lockMode }
		);
		if (!report) {
			throw new NotFoundException(
				apiError(
					AbuseReportErrorCode.REPORT_NOT_FOUND,
					'The abuse report does not exist.'
				)
			);
		}
		return report;
	}
}

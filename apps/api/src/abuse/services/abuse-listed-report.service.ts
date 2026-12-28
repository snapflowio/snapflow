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
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	ABUSE_THREAT_LIST_JOB,
	THREAT_LISTED_CATEGORIES,
	THREAT_LISTED_TAKEDOWN_NOTE,
	UNDECIDED_REPORT_STATUSES,
} from '../constants/abuse-threat-list.constants';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseCaseAction } from '../enums/abuse-case-action.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';
import { AbuseCaseActionService } from './abuse-case-action.service';
import { AbuseReportReviewService } from './abuse-report-review.service';
import { AbuseThreatListService } from './abuse-threat-list.service';

type ListedReport = Pick<
	AbuseReport,
	'id' | 'url' | 'category' | 'status' | 'abuseCaseId'
>;

@Injectable()
export class AbuseListedReportService {
	private readonly logger = new Logger(AbuseListedReportService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly threatList: AbuseThreatListService,
		private readonly actions: AbuseCaseActionService,
		private readonly reviews: AbuseReportReviewService
	) {}

	async confirmUndecided(): Promise<void> {
		if (!this.threatList.enabled) return;
		const reports = await this.entityManager.fork().find(
			AbuseReport,
			{
				category: { $in: [...THREAT_LISTED_CATEGORIES] },
				status: { $in: [...UNDECIDED_REPORT_STATUSES] },
				abuseCaseId: { $ne: null },
			},
			{
				orderBy: { createdAt: QueryOrder.DESC },
				limit: ABUSE_THREAT_LIST_JOB.batchSize,
			}
		);
		for (const report of reports) {
			await this.confirm(report).catch((error: unknown) =>
				this.logger.error(
					`Could not act on listed abuse report ${report.id}: ${errorMessage(error)}`
				)
			);
		}
	}

	async confirm({
		id,
		url,
		category,
		status,
		abuseCaseId,
	}: ListedReport): Promise<void> {
		if (
			!url ||
			!abuseCaseId ||
			!THREAT_LISTED_CATEGORIES.has(category) ||
			!UNDECIDED_REPORT_STATUSES.has(status) ||
			!(await this.threatList.lists(url))
		) {
			return;
		}
		const decided = await this.entityManager
			.fork()
			.transactional((manager) => this.takeDown(manager, id, abuseCaseId));
		if (decided) {
			await this.reviews.informReporter(decided, AbuseReportStatus.ACTIONED);
		}
	}

	private async takeDown(
		manager: EntityManager,
		reportId: string,
		abuseCaseId: string
	): Promise<AbuseReport | null> {
		const abuseCase = await manager.findOne(
			AbuseCase,
			{ id: abuseCaseId, status: { $ne: AbuseCaseStatus.RESOLVED } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const report = await manager.findOne(
			AbuseReport,
			{ id: reportId, status: { $in: [...UNDECIDED_REPORT_STATUSES] } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!abuseCase || !report) return null;
		const now = await databaseNow(manager);
		report.status = AbuseReportStatus.ACTIONED;
		report.decidedAt = now;
		report.decisionNote = THREAT_LISTED_TAKEDOWN_NOTE;
		if (abuseCase.previewDisabledAt === null) {
			await this.actions.record(
				manager,
				abuseCase,
				AbuseCaseAction.DISABLE_PREVIEW,
				{ actorId: null, note: THREAT_LISTED_TAKEDOWN_NOTE },
				now
			);
		}
		await manager.flush();
		return report;
	}
}

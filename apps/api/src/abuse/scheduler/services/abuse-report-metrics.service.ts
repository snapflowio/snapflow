/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Injectable,
	type OnApplicationBootstrap,
	type OnModuleDestroy,
} from '@nestjs/common';
import type { BatchObservableCallback } from '@opentelemetry/api';
import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { reachedAutomationLimits } from '../../queries/abuse-automation.query';
import { abuseReportBacklog } from '../../queries/abuse-report-backlog.query';
import {
	openAppeals,
	pendingSuspensionProposals,
} from '../../queries/abuse-review-backlog.query';
import {
	counterNoticesAwaitingRestoration,
	counterNoticesPastRestoreBy,
	unforwardedCounterNotices,
} from '../../queries/counter-notice.query';

const reportInstruments = lazyInstrument((meter) => ({
	meter,
	open: meter.createObservableGauge(METRIC_NAME.ABUSE_REPORTS_OPEN, {
		description: 'Abuse reports waiting for a decision, by category',
		unit: METRIC_UNIT.REPORTS,
	}),
	overdue: meter.createObservableGauge(METRIC_NAME.ABUSE_REPORTS_OVERDUE, {
		description:
			'Abuse reports past their response target without a decision, by category',
		unit: METRIC_UNIT.REPORTS,
	}),
	dueSoon: meter.createObservableGauge(METRIC_NAME.ABUSE_REPORTS_DUE_SOON, {
		description:
			'Abuse reports without a decision whose response target is reached within the alert lead time, by category',
		unit: METRIC_UNIT.REPORTS,
	}),
	awaitingRestoration: meter.createObservableGauge(
		METRIC_NAME.ABUSE_COUNTER_NOTICES_AWAITING_RESTORATION,
		{
			description:
				'Counter-noticed copyright reports inside their restoration window that are neither restored nor stopped by a court action',
			unit: METRIC_UNIT.REPORTS,
		}
	),
	oldestUnforwardedAge: meter.createObservableGauge(
		METRIC_NAME.ABUSE_COUNTER_NOTICES_OLDEST_UNFORWARDED_AGE,
		{
			description:
				'Age of the oldest counter-notice whose complainant copy was not sent yet, 0 while none waits',
			unit: METRIC_UNIT.SECONDS,
		}
	),
	proposalsPending: meter.createObservableGauge(
		METRIC_NAME.ABUSE_SUSPENSION_PROPOSALS_PENDING,
		{
			description:
				'Abuse cases whose proposed suspension waits for a person to confirm or reject it',
			unit: METRIC_UNIT.CASES,
		}
	),
	pastRestoreBy: meter.createObservableGauge(
		METRIC_NAME.ABUSE_COUNTER_NOTICES_PAST_RESTORE_BY,
		{
			description:
				'Counter-noticed copyright reports past their restore-by time without a restoration or court action',
			unit: METRIC_UNIT.REPORTS,
		}
	),
	forwardOverdue: meter.createObservableGauge(
		METRIC_NAME.ABUSE_COUNTER_NOTICES_FORWARD_OVERDUE,
		{
			description:
				'Counter-notices whose complainant copy was not sent within one business day of receipt',
			unit: METRIC_UNIT.REPORTS,
		}
	),
	appealsOpen: meter.createObservableGauge(METRIC_NAME.ABUSE_APPEALS_OPEN, {
		description: 'Appeals on open abuse cases that wait for a decision',
		unit: METRIC_UNIT.CASES,
	}),
	limitsReached: meter.createObservableGauge(
		METRIC_NAME.ABUSE_AUTOMATION_LIMITS_REACHED,
		{
			description:
				'Safety limits on automatic abuse actions, overall and per machine, that are reached right now',
			unit: METRIC_UNIT.LIMITS,
		}
	),
}));

@Injectable()
export class AbuseReportMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	constructor(private readonly entityManager: EntityManager) {}

	private readonly observe: BatchObservableCallback = async (result) => {
		const instruments = reportInstruments();
		const { open, overdue, dueSoon } = instruments;
		const now = await databaseNow(this.entityManager.fork());
		const [
			rows,
			pastDeadline,
			restorable,
			unforwarded,
			proposals,
			appeals,
			limits,
		] = await Promise.all([
			abuseReportBacklog(this.entityManager.fork()),
			counterNoticesPastRestoreBy(this.entityManager.fork()),
			counterNoticesAwaitingRestoration(this.entityManager.fork()),
			unforwardedCounterNotices(this.entityManager.fork()),
			pendingSuspensionProposals(this.entityManager.fork()),
			openAppeals(this.entityManager.fork()),
			reachedAutomationLimits(this.entityManager.fork(), now),
		]);
		result.observe(instruments.pastRestoreBy, pastDeadline);
		result.observe(instruments.awaitingRestoration, restorable);
		result.observe(instruments.forwardOverdue, unforwarded.overdue);
		result.observe(
			instruments.oldestUnforwardedAge,
			unforwarded.oldestAgeSeconds
		);
		result.observe(instruments.proposalsPending, proposals);
		result.observe(instruments.appealsOpen, appeals);
		result.observe(instruments.limitsReached, limits);
		const byCategory = new Map(rows.map((row) => [row.category, row]));
		for (const category of Object.values(AbuseReportCategory)) {
			const attributes = { [METRIC_ATTRIBUTE.ABUSE_CATEGORY]: category };
			const row = byCategory.get(category);
			result.observe(open, row?.open ?? 0, attributes);
			result.observe(overdue, row?.overdue ?? 0, attributes);
			result.observe(dueSoon, row?.dueSoon ?? 0, attributes);
		}
	};

	onApplicationBootstrap(): void {
		const { meter, ...instruments } = reportInstruments();
		meter.addBatchObservableCallback(this.observe, Object.values(instruments));
	}

	onModuleDestroy(): void {
		const { meter, ...instruments } = reportInstruments();
		meter.removeBatchObservableCallback(
			this.observe,
			Object.values(instruments)
		);
	}
}

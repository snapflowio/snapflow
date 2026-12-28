/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const METRICS_ENDPOINT_PATH = '/metrics';

export const SCHEDULED_JOB_STALL_PERIODS = 3;

export const SNAPFLOW_METER_NAME = 'snapflow';

export const SCHEDULED_JOB_FAILING_SINCE_KEY = 'scheduled-job:failing-since';

export const METRIC_NAME = {
	SCHEDULED_JOB_RUNS: 'snapflow.scheduled_job.runs',
	SCHEDULED_JOB_DURATION: 'snapflow.scheduled_job.duration',
	SCHEDULED_JOB_IN_FLIGHT_AGE: 'snapflow.scheduled_job.in_flight_age',
	SCHEDULED_JOB_STALL_AFTER: 'snapflow.scheduled_job.stall_after',
	SCHEDULED_JOB_FAILING_SINCE: 'snapflow.scheduled_job.failing_since',
	MACHINE_JOB_PROJECTIONS_FAILED: 'snapflow.machine_job.projections_failed',
	EMAIL_SENDS: 'snapflow.email.sends',
	REALTIME_OUTBOX_EVENTS: 'snapflow.realtime_outbox.events',
	REALTIME_OUTBOX_OLDEST_PENDING_AGE:
		'snapflow.realtime_outbox.oldest_pending_age',
	ABUSE_REPORTS_OPEN: 'snapflow.abuse_reports.open',
	ABUSE_REPORTS_OVERDUE: 'snapflow.abuse_reports.overdue',
	ABUSE_REPORTS_DUE_SOON: 'snapflow.abuse_reports.due_soon',
	ABUSE_COUNTER_NOTICES_AWAITING_RESTORATION:
		'snapflow.abuse_counter_notices.awaiting_restoration',
	ABUSE_COUNTER_NOTICES_OLDEST_UNFORWARDED_AGE:
		'snapflow.abuse_counter_notices.oldest_unforwarded_age',
	ABUSE_APPEALS_OPEN: 'snapflow.abuse_appeals.open',
	ABUSE_AUTOMATION_LIMITS_REACHED: 'snapflow.abuse_automation.limits_reached',
	ABUSE_SUSPENSION_PROPOSALS_PENDING:
		'snapflow.abuse_suspension_proposals.pending',
	ABUSE_COUNTER_NOTICES_PAST_RESTORE_BY:
		'snapflow.abuse_counter_notices.past_restore_by',
	ABUSE_COUNTER_NOTICES_FORWARD_OVERDUE:
		'snapflow.abuse_counter_notices.forward_overdue',
	SETTLEMENT_CHAIN_IDENTITY_UNVERIFIED_AGE:
		'snapflow.settlement.chain_identity_unverified_age',
	SETTLEMENT_CLAIM_LIMIT_GLOBAL_USED_RATIO:
		'snapflow.settlement.claim_limit_global_used_ratio',
	SETTLEMENT_VOUCHER_ISSUE_LAG: 'snapflow.settlement.voucher_issue_lag',
	MACHINE_DESIRED_STATE_WITHHELD_WORKLOADS:
		'snapflow.machine.desired_state.withheld_workloads',
	USAGE_RECONCILIATION_STUCK: 'snapflow.usage_reconciliation.stuck',
	CONSUMPTION_TAX_REGISTRATION_DUE_REVENUE:
		'snapflow.consumption_tax.registration_due_revenue_usd',
	CONSUMPTION_TAX_RETURNS_OPEN: 'snapflow.consumption_tax.returns_open',
	CONSUMPTION_TAX_RETURN_DEADLINE:
		'snapflow.consumption_tax.return_deadline_timestamp',
} as const;

export const METRIC_ATTRIBUTE = {
	JOB_NAME: 'job.name',
	OUTCOME: 'outcome',
	EMAIL_CATEGORY: 'email.category',
	OUTBOX_STATUS: 'outbox.status',
	ABUSE_CATEGORY: 'abuse.category',
	WITHHELD_REASON: 'withheld.reason',
	TAX_COUNTRY: 'tax.country',
	RETURN_STATE: 'return.state',
	USAGE_SOURCE: 'usage.source',
} as const;

export const MetricOutcome = {
	SUCCESS: 'success',
	FAILURE: 'failure',
} as const;

export const SCHEDULED_JOB_SKIPPED_OUTCOME = 'skipped';

export type MetricOutcome = (typeof MetricOutcome)[keyof typeof MetricOutcome];

export const METRIC_UNIT = {
	SECONDS: 's',
	EVENTS: '{event}',
	RUNS: '{run}',
	EMAILS: '{email}',
	REPORTS: '{report}',
	CASES: '{case}',
	LIMITS: '{limit}',
	WORKLOADS: '{workload}',
	JOBS: '{job}',
	USD: '{usd}',
	RETURNS: '{return}',
	USAGE_LINES: '{line}',
	RATIO: '1',
} as const;

export const SCHEDULED_JOB_DURATION_BUCKETS_SECONDS: readonly number[] = [
	0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300,
	600,
];

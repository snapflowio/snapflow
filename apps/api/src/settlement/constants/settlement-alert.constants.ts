/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const SETTLEMENT_ALERT = {
	NO_SUBJECT: '',
	SUBJECT_SEPARATOR: ':',
	REQUEST_TIMEOUT_MILLISECONDS: 10 * MILLISECONDS_PER_SECOND,
	SUMMARY_MAXIMUM_LENGTH: 1_000,
	ALERTMANAGER_ALERTS_PATH: '/api/v2/alerts',
	ALERT_NAME: 'SettlementAlert',
	ALERT_ID_LABEL: 'alert_id',
	KIND_LABEL: 'kind',
	SEVERITY: 'critical',
	CLOSED_RETENTION_DAYS: 365,
} as const;

export const SETTLEMENT_ALERT_PUBLISHING = {
	JOB: 'publish-settlement-alerts',
	LOCK_TTL_SECONDS: 2 * SECONDS_PER_MINUTE,
	ASSERTION_LEASE_SECONDS: 30 * SECONDS_PER_MINUTE,
	BATCH_SIZE: 500,
} as const;

export const SETTLEMENT_ALERT_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const SettlementAlertErrorCode = {
	NOT_FOUND: 'settlement_alert_not_found',
} as const;

export const SettlementAlertState = {
	FIRING: 'firing',
	ACKNOWLEDGED: 'acknowledged',
	CLEARED: 'cleared',
} as const;

export type SettlementAlertState =
	(typeof SettlementAlertState)[keyof typeof SettlementAlertState];

export const SettlementAlertKind = {
	BILLING_EVIDENCE_HELD: 'billing-evidence-held',
	BILLING_EVIDENCE_MISSING: 'billing-evidence-missing',
	CHAIN_IDENTITY_MISMATCH: 'chain-identity-mismatch',
	COLLECTION_DEADLINE_MISSED: 'collection-deadline-missed',
	COLLECTION_FAILED: 'collection-failed',
	CUSTODY_CHECK_FAILED: 'custody-check-failed',
	EARNINGS_REDUCTION_SHORT: 'earnings-reduction-short',
	ESCROW_INDEXER_FAILING: 'escrow-indexer-failing',
	ESCROW_INDEXER_LAGGING: 'escrow-indexer-lagging',
	ESCROW_INSOLVENT: 'escrow-insolvent',
	HOST_FUNDS_SHORT: 'host-funds-short',
	LEDGER_DRIFT: 'ledger-drift',
	MACHINE_ERASED_UNCONFIRMED: 'machine-erased-unconfirmed',
	OFAC_REPORT_DUE: 'ofac-report-due',
	PAYOUT_CHANGE_UNAPPROVED: 'payout-change-unapproved',
	PAYOUTS_INSOLVENT: 'payouts-insolvent',
	POSTING_FAILED: 'posting-failed',
	POSTING_LIMIT_REACHED: 'posting-limit-reached',
	RECONCILIATION_FAILED: 'reconciliation-failed',
	REFUND_AWAITING_SANCTIONED: 'refund-awaiting-sanctioned',
	REFUND_PAID_AFTER_CANCEL: 'refund-paid-after-cancel',
	REFUND_PAYMENT_UNMATCHED: 'refund-payment-unmatched',
	REFUNDS_DUE: 'refunds-due',
	RELAYER_BALANCE_LOW: 'relayer-balance-low',
	RELAYER_FEE_CAP_REACHED: 'relayer-fee-cap-reached',
	RELAYER_ROTATED_TRANSACTION_STUCK: 'relayer-rotated-transaction-stuck',
	RELAYER_TRANSACTION_STALLED: 'relayer-transaction-stalled',
	SANCTIONS_APPEAL: 'sanctions-appeal',
	SANCTIONS_DELISTED: 'sanctions-delisted',
	SANCTIONS_DEPOSITS_DENIED: 'sanctions-deposits-denied',
	SANCTIONS_ENFORCEMENT_FAILED: 'sanctions-enforcement-failed',
	SANCTIONS_LIST_HELD: 'sanctions-list-held',
	SANCTIONS_LIST_STALE: 'sanctions-list-stale',
	SANCTIONS_MATCH: 'sanctions-match',
	SANCTIONS_RESCREEN_FAILED: 'sanctions-rescreen-failed',
	SANCTIONS_REVIEW_OVERDUE: 'sanctions-review-overdue',
	UNCOLLECTED_WRITE_OFF: 'uncollected-write-off',
} as const;

export type SettlementAlertKind =
	(typeof SettlementAlertKind)[keyof typeof SettlementAlertKind];

export const RELAYER_HEALTH = {
	CLAIM_KEY: 'check-settlement-relayer-health',
	INTERVAL_SECONDS: 5 * SECONDS_PER_MINUTE,
	RUNWAY_CLAIM_BATCHES: 50n,
	STALLED_TRANSACTION_SECONDS: 10 * SECONDS_PER_MINUTE,
} as const;

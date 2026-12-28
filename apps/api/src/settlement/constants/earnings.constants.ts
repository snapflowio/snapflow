/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ReductionReason,
	type ReductionReasonValue,
} from '@snapflow/contracts/payouts';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { EarningsReductionReason } from '../enums/earnings/earnings-reduction-reason.enum';
import { CustomerRefundReason } from '../enums/refunds/customer-refund-reason.enum';

export const EARNINGS_POSTING = {
	CLAIM_KEY: 'post-host-earnings',
	INTERVAL_SECONDS: SECONDS_PER_HOUR,
	PLAN_CHARGE_LIMIT: 20_000,
	PLAN_LOCK_KEY: 'earnings-posting-plan',
} as const;

export const EARNINGS_REDUCTION_RELAY = {
	BATCH_SIZE: 20,
} as const;

export const HOST_AUTO_WITHDRAW = {
	CLAIM_KEY: 'withdraw-host-earnings',
	CURSOR_KEY: 'withdraw-host-earnings:cursor',
	BATCH_SIZE: 50,
} as const;

export const CUSTOMER_REFUND_PAYMENT = {
	CLAIM_KEY: 'detect-paid-customer-refunds',
	INTERVAL_SECONDS: 5 * SECONDS_PER_MINUTE,
	AWAITING_ALERT_SECONDS: 3 * SECONDS_PER_DAY,
} as const;

export const HOST_OFFSET_WINDOW_DAYS = 30;

export const OFFSETLESS_REDUCTION_REASONS: ReadonlySet<EarningsReductionReason> =
	new Set([EarningsReductionReason.SANCTIONS_BLOCK]);

export { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';

export const CUSTOMER_REFUND_ROUTE = {
	CONTROLLER: 'admin/refunds',
	CREATE: '/admin/refunds',
} as const;

export const EARNINGS_REDUCTION_ROUTE = {
	CONTROLLER: 'admin/earnings/reductions',
	CREATE: '/admin/earnings/reductions',
} as const;

export const CUSTOMER_REFUND_MAX_CHARGES = 500;

export const CUSTOMER_REFUND_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const EARNINGS_REDUCTION_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const HOST_FUNDED_REFUND_REDUCTIONS: ReadonlyMap<
	CustomerRefundReason,
	EarningsReductionReason
> = new Map([
	[CustomerRefundReason.FAILED_SUPPLY, EarningsReductionReason.FAILED_SUPPLY],
	[CustomerRefundReason.METERING_ERROR, EarningsReductionReason.METERING_ERROR],
	[CustomerRefundReason.FRAUD_VICTIM, EarningsReductionReason.FRAUD],
]);

export const CONTRACT_REDUCTION_REASON = {
	[EarningsReductionReason.FAILED_SUPPLY]: ReductionReason.FailedSupply,
	[EarningsReductionReason.FRAUD]: ReductionReason.Fraud,
	[EarningsReductionReason.PAYMENT_REVERSED]: ReductionReason.PaymentReversed,
	[EarningsReductionReason.METERING_ERROR]: ReductionReason.MeteringError,
	[EarningsReductionReason.SANCTIONS_BLOCK]: ReductionReason.SanctionsBlock,
} as const satisfies Record<EarningsReductionReason, ReductionReasonValue>;

export const METERING_CREDIT_NOTE =
	'More was collected for this charge than its metered usage came to; the difference was credited automatically.';

export const SAFE_REFUND_BATCH = {
	NAME: 'Snapflow customer refund',
} as const;

export const SAFE_MARGIN_WITHDRAWAL_BATCH = {
	NAME: 'Snapflow fee withdrawal',
} as const;

export const RefundErrorCode = {
	REFUND_NOT_FOUND: 'customer_refund_not_found',
	REFUND_NOT_CANCELLABLE: 'customer_refund_not_cancellable',
	REFUND_BATCH_PENDING: 'customer_refund_batch_pending',
	REFUND_RECOVERY_IN_FLIGHT: 'customer_refund_recovery_in_flight',
	REFUND_EXCEEDS_CHARGES: 'customer_refund_exceeds_charges',
	REFUND_AMOUNT_REQUIRED: 'customer_refund_amount_required',
	CHARGES_NOT_FOUND: 'customer_refund_charges_not_found',
	MARGIN_INSUFFICIENT: 'customer_refund_margin_insufficient',
	TEAM_WALLET_REQUIRED: 'customer_refund_team_wallet_required',
	REFUND_SANCTIONS_CASE: 'customer_refund_sanctions_case',
	HOST_NOT_FOUND: 'earnings_reduction_host_not_found',
	SANCTIONS_CASE_REQUIRED: 'earnings_reduction_sanctions_case_required',
	NOTHING_LOCKED: 'earnings_reduction_nothing_locked',
} as const;

export type RefundErrorCode =
	(typeof RefundErrorCode)[keyof typeof RefundErrorCode];

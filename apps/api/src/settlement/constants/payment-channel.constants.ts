/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { BILLING_POLICY } from '../../billing/constants/billing-policy.constants';

export const VOUCHER_ISSUER = {
	JOB: 'issue-settlement-vouchers',
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE / 2,
	BATCH_SIZE: 100,
	CONCURRENCY: 4,
} as const;

export const VOUCHER_CADENCE = {
	INTERVAL_SECONDS: 60,
	GRACE_INTERVALS: 2,
} as const;

export const PLATFORM_SERVICE_BILLER = {
	JOB: 'bill-platform-services',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const CHARGE_SETTLE_DELAY_MILLISECONDS =
	BILLING_POLICY.accountingWindowMinutes * MILLISECONDS_PER_MINUTE;

export const SETTLEMENT_WAKE_TOPIC = 'settlement-channels';

export const SettlementErrorCode = {
	CHANNEL_NOT_FOUND: 'payment_channel_not_found',
	TEAM_WALLET_REQUIRED: 'team_wallet_required',
	DELEGATED_SIGNER_UNAVAILABLE: 'delegated_signer_unavailable',
	DELEGATED_SIGNER_ALREADY_AUTHORIZED: 'delegated_signer_already_authorized',
	AUTOMATIC_PAYMENTS_REQUIRED: 'automatic_payments_required',
	HOST_KEY_REQUIRED: 'machine_host_key_required',
	CHAIN_UNAVAILABLE: 'settlement_chain_unavailable',
	MARGIN_NOT_WITHDRAWABLE: 'settlement_margin_not_withdrawable',
} as const;

export type SettlementErrorCode =
	(typeof SettlementErrorCode)[keyof typeof SettlementErrorCode];

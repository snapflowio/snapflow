/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	HOST_EXIT_WINDOW,
	RELAYER_SETTLE_WINDOW,
} from '@snapflow/contracts/escrow';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { SettlementErrorCode } from './payment-channel.constants';

export const SETTLEMENT_OPERATOR = {
	JOB: 'operate-settlement',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
	BATCH_SIZE: 50,
} as const;

export const HOST_WITHDRAWAL_SIGNATURE_SECONDS = {
	LIFETIME: 30 * SECONDS_PER_MINUTE,
	MINIMUM_REMAINING: 2 * SECONDS_PER_MINUTE,
	MAXIMUM_LIFETIME: SECONDS_PER_DAY,
} as const;

export const HOST_SETTLEMENT_GAS = {
	WITHDRAWAL: 180_000n,
	PER_CLAIM: 110_000n,
} as const;

export const CLAIM_BATCH_OVERHEAD_GAS = 50_000n;

export const ETH_USD_FEED_MAXIMUM_AGE_SECONDS = SECONDS_PER_HOUR;

export const PLATFORM_SETTLEMENT = {
	CLAIM_KEY: 'settle-platform-channels',
	INTERVAL_SECONDS: SECONDS_PER_DAY,
} as const;

export const HOST_SETTLEMENT_FAILURE = {
	EXPIRED: 'its deadline came before it could be sent',
	UNDERPAID: 'its relay fee no longer covers the gas at the current price',
	GAS_ABOVE_MAXIMUM_FEE:
		'its gas costs more than the most relay fee the escrow allows; settle again once gas is cheaper',
	DROPPED: 'dropped; relaying again',
	DEFERRED:
		"some claims paid less than signed, most often trimmed by the escrow's hourly claim limit; settle the rest again later",
	UNPAID:
		"its claims would pay nothing; the customers' balances, signers or claim limits no longer cover them",
	BELOW_GAS:
		"its claims would pay the host less than the relayer's gas; settle once more has accrued",
	EARNINGS_WITHDRAWN:
		'the earnings past the withdrawal delay no longer cover its relay fee; they were withdrawn since it was queued',
} as const;

export const CLAIM_ONLY_SETTLEMENTS = {
	KEY_PREFIX: 'claim-only-settlements:',
	PER_CLAIM_EPOCH: 1,
} as const;

export const HostSettlementErrorCode = {
	HOST_KEY_REQUIRED: SettlementErrorCode.HOST_KEY_REQUIRED,
	PAYOUT_WALLET_REQUIRED: 'payout_wallet_required',
	PAYOUT_UNREGISTERED: 'payout_unregistered',
	PAYOUT_NOT_PINNED: 'payout_not_pinned',
	CLAIM_LIMIT_REACHED: 'claim_limit_reached',
	CHANNEL_NOT_SETTLEABLE: 'payment_channel_not_settleable',
	SETTLEMENT_IN_FLIGHT: 'host_settlement_in_flight',
	NONCE_STALE: 'host_withdrawal_nonce_stale',
	DEADLINE_INVALID: 'host_withdrawal_deadline_invalid',
	SIGNATURE_INVALID: 'host_withdrawal_signature_invalid',
	RELAY_FEE_TOO_LOW: 'relay_fee_too_low',
	SIMULATION_FAILED: 'host_settlement_simulation_failed',
	PAYOUT_BELOW_MINIMUM: 'host_payout_below_minimum',
	RELAY_FEE_EXCEEDS_PAYOUT: 'relay_fee_exceeds_payout',
	CLAIMS_UNPAID: 'host_settlement_claims_unpaid',
	CLAIM_ONLY_LIMITED: 'claim_only_settlement_limited',
} as const;

export const DEADLINE_CLAIMS = {
	CLAIM_KEY: 'claim-host-channels-before-deadlines',
	INTERVAL_SECONDS: 15 * SECONDS_PER_MINUTE,
	NOTICE_SECONDS: Number(RELAYER_SETTLE_WINDOW + HOST_EXIT_WINDOW),
} as const;

export const HOST_PAYOUT_CHECK_SECONDS = SECONDS_PER_MINUTE;

export const HOST_DAILY_EARNINGS_QUERY = {
	minimumDays: 1,
	defaultDays: 30,
	maximumDays: 90,
} as const;

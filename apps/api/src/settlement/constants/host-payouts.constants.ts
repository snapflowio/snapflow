/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { HostWithdrawalState } from '../enums/payouts/host-withdrawal-state.enum';
import { PayoutRegistrationErrorCode } from './payout-registration.constants';

export const HOST_PAYOUT_RELAY = {
	BATCH_SIZE: 50,
} as const;

export const HOST_EARNINGS_READ_BATCH_SIZE = 100;

export const SUPPLIER_ACCOUNT_REFRESH = {
	RUN_LIMIT: 2_000,
	BATCH_SIZE: HOST_EARNINGS_READ_BATCH_SIZE,
} as const;

export const ETH_USD_FEED_MAXIMUM_AGE_SECONDS = SECONDS_PER_HOUR;

export const HOST_WITHDRAWAL_REQUEST = {
	QUEUE_KEY: 'withdraw-host-earnings:requests',
	REFUSAL_KEY: 'withdraw-host-earnings:refused',
	BATCH_SIZE: 50,
	MINIMUM_CENTS: 100,
	LIFETIME_SECONDS: SECONDS_PER_HOUR,
	REFUSAL_SECONDS: SECONDS_PER_HOUR,
	OUTCOME_SECONDS: SECONDS_PER_DAY,
} as const;

export const HostWithdrawalErrorCode = {
	BELOW_MINIMUM: 'host_withdrawal_below_minimum',
	HELD: 'host_withdrawal_held',
	PAYOUT_WALLET_MISSING: PayoutRegistrationErrorCode.PAYOUT_WALLET_REQUIRED,
	PAYOUT_WALLET_PENDING: 'host_withdrawal_payout_wallet_pending',
} as const;

export const HOST_WITHDRAWAL_REFUSAL = {
	[HostWithdrawalState.BELOW_MINIMUM]: {
		code: HostWithdrawalErrorCode.BELOW_MINIMUM,
		message:
			'No machine holds enough withdrawable earnings to be paid out on request yet',
	},
	[HostWithdrawalState.HELD]: {
		code: HostWithdrawalErrorCode.HELD,
		message: 'Payouts of this organization are held',
	},
	[HostWithdrawalState.PAYOUT_WALLET_MISSING]: {
		code: HostWithdrawalErrorCode.PAYOUT_WALLET_MISSING,
		message: 'Set a payout wallet before withdrawing',
	},
	[HostWithdrawalState.PAYOUT_WALLET_PENDING]: {
		code: HostWithdrawalErrorCode.PAYOUT_WALLET_PENDING,
		message:
			'The payouts contract does not pay the payout wallet yet; withdraw once the change takes effect',
	},
} as const satisfies Partial<
	Record<HostWithdrawalState, { code: string; message: string }>
>;

export const HOST_DAILY_EARNINGS_QUERY = {
	minimumDays: 1,
	defaultDays: 30,
	maximumDays: 90,
} as const;

export const HOST_EARNINGS_PAGE_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

export const SETTLEMENT_OPERATIONS_QUERY = {
	defaultLimit: 25,
	maximumLimit: 100,
} as const;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const HELD_FUND = {
	ESCROW_BALANCE: 'escrow_balance',
	OPEN_PAYMENT_CHANNELS: 'open_payment_channels',
	HOST_EARNINGS: 'host_earnings',
	HOST_EARNINGS_UNPINNED: 'host_earnings_unpinned',
	ACCOUNT_SUSPENDED: 'account_suspended',
	REFUND_PENDING: 'refund_pending',
	SANCTIONS_CASE_OPEN: 'sanctions_case_open',
	LEDGER_CREDIT: 'ledger_credit',
	WALLET_USDC: 'wallet_usdc',
} as const;

export type HeldFund = (typeof HELD_FUND)[keyof typeof HELD_FUND];

export const heldFundSchema = contract('HeldFund', z.enum(HELD_FUND));

export const CUSTOMER_HELD_FUNDS: readonly HeldFund[] = [
	HELD_FUND.ESCROW_BALANCE,
	HELD_FUND.WALLET_USDC,
];

export const HELD_FUND_LABEL = {
	[HELD_FUND.ESCROW_BALANCE]: 'an escrow balance',
	[HELD_FUND.OPEN_PAYMENT_CHANNELS]:
		'payment channels still being billed or paid',
	[HELD_FUND.HOST_EARNINGS]: 'host earnings not yet paid out',
	[HELD_FUND.HOST_EARNINGS_UNPINNED]:
		'host earnings with no payout address registered to receive them',
	[HELD_FUND.ACCOUNT_SUSPENDED]: 'a team wallet suspended for review',
	[HELD_FUND.REFUND_PENDING]: 'a refund Snapflow has not paid yet',
	[HELD_FUND.SANCTIONS_CASE_OPEN]: 'an open sanctions review',
	[HELD_FUND.LEDGER_CREDIT]: 'refunded billing credit Snapflow still owes back',
	[HELD_FUND.WALLET_USDC]: 'USDC in the team wallet',
} as const satisfies Record<HeldFund, string>;

export const HeldFundsErrorCode = {
	ORGANIZATION_HOLDS_FUNDS: 'ORGANIZATION_HOLDS_FUNDS',
	ACCOUNT_HOLDS_FUNDS: 'ACCOUNT_HOLDS_FUNDS',
	PAYOUT_WALLET_HOLDS_FUNDS: 'PAYOUT_WALLET_HOLDS_FUNDS',
	FUNDS_UNREADABLE: 'HELD_FUNDS_CHAIN_UNAVAILABLE',
} as const;

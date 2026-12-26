/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SettlementTransactionKind = {
	COLLECTION_CLAIM: 'collection_claim',
	EARNINGS_POSTING: 'earnings_posting',
	EARNINGS_REDUCTION: 'earnings_reduction',
	HOST_WITHDRAWAL: 'host_withdrawal',
	PAYOUT_REGISTRATION: 'payout_registration',
	DENY_DEPOSITS: 'deny_deposits',
	LOWER_POSTING_LIMIT: 'lower_posting_limit',
	WALLET_TRANSACTION: 'wallet_transaction',
	AUTO_TOP_UP: 'auto_top_up',
	SWEEP: 'sweep',
	PAUSE_ESCROW: 'pause_escrow',
	LOWER_CLAIM_LIMITS: 'lower_claim_limits',
} as const;

export type SettlementTransactionKind =
	(typeof SettlementTransactionKind)[keyof typeof SettlementTransactionKind];

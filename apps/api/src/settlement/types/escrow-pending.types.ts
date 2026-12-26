/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address, Hash } from 'viem';
import type {
	PendingAutoTopUpChangeDto,
	PendingEscrowDepositDto,
	PendingWithdrawalChangeDto,
} from '../dto/escrow/escrow-pending.dto';

export type ChainDeposit = Omit<
	PendingEscrowDepositDto,
	'requiredConfirmations'
>;

export interface ChainPendingChanges {
	safeBlock: number;
	deposits: ChainDeposit[];
	withdrawalChanges: PendingWithdrawalChangeDto[];
	autoTopUpChanges: PendingAutoTopUpChangeDto[];
}

export interface CachedPendingChanges {
	expiresAt: number;
	changes: Promise<ChainPendingChanges>;
}

export interface PendingRange {
	wallet: Address;
	fromBlock: bigint;
	unindexedFromBlock: bigint;
	toBlock: bigint;
}

export interface PendingLog {
	blockNumber: bigint;
	blockHash: Hash;
	transactionHash: Hash;
	logIndex: number;
}

export interface PendingAutoTopUpLog extends PendingLog {
	args: { payer: Address };
}

export interface PendingWithdrawalLog extends PendingLog {
	args: { amount: bigint };
}

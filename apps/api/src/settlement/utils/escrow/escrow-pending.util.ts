/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Hash } from 'viem';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { ESCROW_PENDING } from '../../constants/escrow.constants';
import type { EscrowDepositStatusDto } from '../../dto/escrow/escrow-deposit-status.dto';
import type { PendingEscrowDepositDto } from '../../dto/escrow/escrow-pending.dto';
import { EscrowDepositStatus } from '../../enums/escrow/escrow-deposit-status.enum';
import type {
	ChainPendingChanges,
	PendingLog,
	PendingRange,
} from '../../types/escrow-pending.types';

export interface PendingRangeBounds {
	deploymentBlock: bigint;
	maximumBlocks: bigint;
	indexedThroughBlock: number | null;
	settledThroughBlock: bigint;
	latestBlock: bigint;
}

export function pendingLogKey(
	log: Pick<PendingEscrowDepositDto, 'transactionHash' | 'logIndex'>
): string {
	return [log.transactionHash, log.logIndex].join(
		ESCROW_PENDING.CACHE_KEY_SEPARATOR
	);
}

export function newestDepositFirst(
	first: Pick<PendingEscrowDepositDto, 'blockNumber' | 'logIndex'>,
	second: Pick<PendingEscrowDepositDto, 'blockNumber' | 'logIndex'>
): number {
	return (
		second.blockNumber - first.blockNumber || second.logIndex - first.logIndex
	);
}

export function newestLogFirst(first: PendingLog, second: PendingLog): number {
	if (first.blockNumber !== second.blockNumber) {
		return first.blockNumber < second.blockNumber ? 1 : -1;
	}
	return second.logIndex - first.logIndex;
}

export function notFoundDeposit(transactionHash: Hash): EscrowDepositStatusDto {
	return {
		transactionHash,
		status: EscrowDepositStatus.NOT_FOUND,
		amountMicroUsd: null,
		blockNumber: null,
	};
}

export function confirmationsAt(
	latestBlock: bigint,
	blockNumber: bigint
): number {
	return Number(maxBigInt(0n, latestBlock - blockNumber + 1n));
}

export function emptyChainPendingChanges(
	safeBlock: bigint
): ChainPendingChanges {
	return {
		safeBlock: Number(safeBlock),
		deposits: [],
		withdrawalChanges: [],
		autoTopUpChanges: [],
	};
}

export function pendingRange(
	wallet: PendingRange['wallet'],
	{
		deploymentBlock,
		maximumBlocks,
		indexedThroughBlock,
		settledThroughBlock,
		latestBlock,
	}: PendingRangeBounds
): PendingRange | null {
	const unindexedFromBlock =
		indexedThroughBlock === null
			? deploymentBlock
			: BigInt(indexedThroughBlock) + 1n;
	const fromBlock = maxBigInt(
		minBigInt(unindexedFromBlock, settledThroughBlock + 1n),
		deploymentBlock,
		latestBlock - maximumBlocks + 1n
	);
	if (fromBlock > latestBlock) return null;
	return { wallet, fromBlock, unindexedFromBlock, toBlock: latestBlock };
}

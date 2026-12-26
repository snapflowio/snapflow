/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import type { Address, ContractEventName, Hash, Hex } from 'viem';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementContract } from '../../enums/settlement-contract.enum';
import type { EscrowIdentity } from '../../types/escrow.types';

type PayoutsEventName = ContractEventName<typeof snapflowSupplierPayoutsAbi>;

const POSTING_RECORDED = 'PostingRecorded' satisfies PayoutsEventName;
const EARNINGS_REDUCED = 'EarningsReduced' satisfies PayoutsEventName;

export type EarningsChainReference =
	| { collectionRef: Hex }
	| { ref: Hex; hostAddress: Address };

interface IndexedTransactionRow {
	transactionHash: Hash;
}

export async function payoutsIndexedThrough(
	manager: EntityManager,
	payouts: EscrowIdentity
): Promise<bigint | null> {
	const cursor = await manager.findOne(SettlementChainCursor, {
		chainId: payouts.chainId,
		contractAddress: payouts.contractAddress,
	});
	return cursor ? BigInt(cursor.lastIndexedBlock) : null;
}

export async function indexedEarningsTransaction(
	manager: EntityManager,
	payouts: EscrowIdentity,
	reference: EarningsChainReference,
	throughBlock: bigint
): Promise<Hash | null> {
	const [kind, matches, values] =
		'collectionRef' in reference
			? ([
					POSTING_RECORDED,
					`lower(event.args->>'collectionRef') = lower(?)`,
					[reference.collectionRef],
				] as const)
			: ([
					EARNINGS_REDUCED,
					`lower(event.args->>'ref') = lower(?) AND lower(event.args->>'host') = lower(?)`,
					[reference.ref, reference.hostAddress],
				] as const);
	const rows = await manager.execute<IndexedTransactionRow[]>(
		`SELECT event."transactionHash"
		 FROM settlement_event event
		 WHERE event."chainId" = ? AND event.contract = ?
		   AND event."contractAddress" = ? AND event.kind = ?
		   AND event."blockNumber" <= ?
		   AND ${matches}
		 ORDER BY event."blockNumber", event."logIndex"
		 LIMIT 1`,
		[
			payouts.chainId,
			SettlementContract.PAYOUTS,
			payouts.contractAddress,
			kind,
			throughBlock.toString(),
			...values,
		]
	);
	return rows[0]?.transactionHash ?? null;
}

export interface IndexedReduction {
	hostAddress: Address;
	ref: Hex;
	amountMicroUsd: bigint;
}

interface IndexedReductionRow {
	hostAddress: Address;
	ref: Hex;
	amountMicroUsd: string;
}

export async function indexedReductions(
	manager: EntityManager,
	payouts: EscrowIdentity,
	refs: readonly Hex[],
	throughBlock: bigint
): Promise<IndexedReduction[]> {
	if (refs.length === 0) return [];
	const rows = await manager.execute<IndexedReductionRow[]>(
		`SELECT event.args->>'host' AS "hostAddress",
			event.args->>'ref' AS ref,
			event.args->>'amount' AS "amountMicroUsd"
		 FROM settlement_event event
		 WHERE event."chainId" = ? AND event.contract = ?
		   AND event."contractAddress" = ? AND event.kind = ?
		   AND event."blockNumber" <= ?
		   AND lower(event.args->>'ref') IN (?)
		 ORDER BY event."blockNumber", event."logIndex"`,
		[
			payouts.chainId,
			SettlementContract.PAYOUTS,
			payouts.contractAddress,
			EARNINGS_REDUCED,
			throughBlock.toString(),
			refs.map((ref) => ref.toLowerCase()),
		]
	);
	return rows.map((row) => ({
		hostAddress: row.hostAddress,
		ref: row.ref,
		amountMicroUsd: BigInt(row.amountMicroUsd),
	}));
}

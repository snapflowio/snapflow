/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	PublicSettlementConfig,
	SafeTransactionBatch,
} from '@snapflow/api-client';
import {
	type BatchedCall,
	batchedSafeCall,
	encodeOwnerSafeExecution,
	safeL2Abi,
} from '@snapflow/contracts/safe';
import { queryOptions } from '@tanstack/svelte-query';
import { readContract } from '@wagmi/core';
import { getAddress, isHex, type TransactionReceipt } from 'viem';
import type { EscrowFunder } from '#lib/api/settlement/escrow-writes.ts';
import { settlementWallets } from '#lib/integrations/wallet/wallet-config.ts';
import { walletCall } from '#lib/integrations/wallet/wallet-error.ts';

const SAFE_SIGNERS_QUERY_SCOPE = 'safe-signers';

export function safeSignersQueryOptions(
	settlement: PublicSettlementConfig,
	safeAddress: string
) {
	return queryOptions({
		queryKey: [
			SAFE_SIGNERS_QUERY_SCOPE,
			settlement.chainId,
			safeAddress,
		] as const,
		queryFn: () =>
			walletCall(async () => {
				const { config } = settlementWallets(settlement);
				const safe = {
					abi: safeL2Abi,
					address: getAddress(safeAddress),
					chainId: settlement.chainId,
				} as const;
				const [owners, threshold] = await Promise.all([
					readContract(config, { ...safe, functionName: 'getOwners' }),
					readContract(config, { ...safe, functionName: 'getThreshold' }),
				]);
				return { owners, threshold };
			}),
	});
}

function safeBatchCall({
	to,
	value,
	data,
}: SafeTransactionBatch['transactions'][number]): BatchedCall {
	if (!isHex(data)) throw new Error('A Safe batch call has invalid data');
	return { to: getAddress(to), value: BigInt(value), data };
}

export async function executeSafeBatch(
	{ executor }: EscrowFunder,
	batch: SafeTransactionBatch
): Promise<TransactionReceipt> {
	if (batch.chainId !== String(executor.chainId)) {
		throw new Error(
			`The Safe batch is for chain ${batch.chainId}, but the wallet is on chain ${executor.chainId}`
		);
	}
	const [receipt] = await executor.execute([
		{
			to: getAddress(batch.meta.createdFromSafeAddress),
			data: encodeOwnerSafeExecution(
				batchedSafeCall(batch.transactions.map(safeBatchCall)),
				executor.account
			),
			abi: safeL2Abi,
		},
	]);
	if (!receipt) throw new Error('The Safe batch sent no transaction');
	return receipt;
}

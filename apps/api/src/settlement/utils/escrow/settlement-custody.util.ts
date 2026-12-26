/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { type Address, erc20Abi, type PublicClient } from 'viem';

export interface CustodyTotals {
	owed: bigint;
	tokenBalance: bigint;
}

export function tokenBalance(
	client: PublicClient,
	tokenAddress: Address,
	holder: Address,
	blockNumber?: bigint
): Promise<bigint> {
	return client.readContract({
		address: tokenAddress,
		abi: erc20Abi,
		functionName: 'balanceOf',
		args: [holder],
		blockNumber,
	});
}

export async function escrowCustody(
	client: PublicClient,
	escrowAddress: Address,
	tokenAddress: Address,
	blockNumber?: bigint
): Promise<CustodyTotals> {
	const [owed, balance] = await Promise.all([
		client.readContract({
			address: escrowAddress,
			abi: snapflowEscrowAbi,
			functionName: 'totalHeld',
			blockNumber,
		}),
		tokenBalance(client, tokenAddress, escrowAddress, blockNumber),
	]);
	return { owed, tokenBalance: balance };
}

export async function payoutsCustody(
	client: PublicClient,
	payoutsAddress: Address,
	tokenAddress: Address,
	blockNumber?: bigint
): Promise<CustodyTotals> {
	const [owed, balance] = await Promise.all([
		client.readContract({
			address: payoutsAddress,
			abi: snapflowSupplierPayoutsAbi,
			functionName: 'outstanding',
			blockNumber,
		}),
		tokenBalance(client, tokenAddress, payoutsAddress, blockNumber),
	]);
	return { owed, tokenBalance: balance };
}

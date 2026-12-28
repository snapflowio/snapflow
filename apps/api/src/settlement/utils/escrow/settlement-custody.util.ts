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
import type { TypedConfigService } from '../../../config/services/typed-config.service';

export interface CustodyTotals {
	owed: bigint;
	tokenBalance: bigint;
}

export interface SettlementCustody {
	escrow: CustodyTotals;
	payouts: CustodyTotals;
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

export async function settlementCustody(
	client: PublicClient,
	config: TypedConfigService,
	blockNumber?: bigint
): Promise<SettlementCustody> {
	const { escrowAddress, supplierPayoutsAddress, usdcAddress } =
		config.get('settlement');
	const token = {
		address: usdcAddress,
		abi: erc20Abi,
		functionName: 'balanceOf',
	} as const;
	const [totalHeld, escrowBalance, outstanding, payoutsBalance] =
		await client.multicall({
			allowFailure: false,
			blockNumber,
			contracts: [
				{
					address: escrowAddress,
					abi: snapflowEscrowAbi,
					functionName: 'totalHeld',
				},
				{ ...token, args: [escrowAddress] },
				{
					address: supplierPayoutsAddress,
					abi: snapflowSupplierPayoutsAbi,
					functionName: 'outstanding',
				},
				{ ...token, args: [supplierPayoutsAddress] },
			],
		});
	return {
		escrow: { owed: totalHeld, tokenBalance: escrowBalance },
		payouts: { owed: outstanding, tokenBalance: payoutsBalance },
	};
}

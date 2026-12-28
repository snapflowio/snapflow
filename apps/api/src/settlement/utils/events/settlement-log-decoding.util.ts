/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { type Log as ChainLog, isAddressEqual, parseEventLogs } from 'viem';
import { SettlementContract } from '../../enums/settlement-contract.enum';
import type {
	SettlementContractIdentity,
	SettlementLog,
} from '../../types/escrow.types';

export type MinedLog = ChainLog<bigint, number, false>;

function chainOrder(left: SettlementLog, right: SettlementLog): number {
	return (
		Number(left.log.blockNumber - right.log.blockNumber) ||
		left.log.logIndex - right.log.logIndex
	);
}

function contractLogs(
	contract: SettlementContract,
	logs: MinedLog[]
): SettlementLog[] {
	switch (contract) {
		case SettlementContract.ESCROW:
			return parseEventLogs({ abi: snapflowEscrowAbi, logs }).map((log) => ({
				contract: SettlementContract.ESCROW,
				log,
			}));
		case SettlementContract.ROUTER:
			return parseEventLogs({ abi: snapflowDepositRouterAbi, logs }).map(
				(log) => ({ contract: SettlementContract.ROUTER, log })
			);
		case SettlementContract.PAYOUTS:
			return parseEventLogs({ abi: snapflowSupplierPayoutsAbi, logs }).map(
				(log) => ({ contract: SettlementContract.PAYOUTS, log })
			);
	}
}

export function decodeSettlementLogs(
	contracts: readonly SettlementContractIdentity[],
	logs: readonly MinedLog[]
): SettlementLog[] {
	return contracts
		.flatMap(({ contract, contractAddress }) =>
			contractLogs(
				contract,
				logs.filter(({ address }) => isAddressEqual(address, contractAddress))
			)
		)
		.sort(chainOrder);
}

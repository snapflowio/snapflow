/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import type {
	Address,
	ContractEventName,
	ContractFunctionArgs,
	GetContractEventsReturnType,
	Hex,
} from 'viem';
import type { SETTLEMENT_CONTRACTS_ABI } from '../constants/escrow.constants';
import type { EscrowBucket } from '../enums/escrow-bucket.enum';

type EscrowAbi = typeof snapflowEscrowAbi;

type SettlementContractsAbi = typeof SETTLEMENT_CONTRACTS_ABI;

export type EscrowEventKind = ContractEventName<SettlementContractsAbi>;

export type EscrowLog = GetContractEventsReturnType<
	SettlementContractsAbi,
	undefined,
	true,
	bigint,
	bigint
>[number];

export type EscrowLogOf<Kind extends EscrowEventKind> = Extract<
	EscrowLog,
	{ eventName: Kind }
>;

export type EscrowClaimItem = ContractFunctionArgs<
	EscrowAbi,
	'nonpayable',
	'claimBatch'
>[0][number];

export type StoredEscrowArgs = Readonly<Record<string, string>>;

export interface EscrowIdentity {
	chainId: number;
	contractAddress: Address;
}

export interface EscrowMovement {
	from: EscrowBucket;
	to: EscrowBucket;
	amount: string;
}

export interface ProjectedEscrowEvent {
	customerAddress: Address | null;
	hostAddress: Address | null;
	channelId: Hex | null;
	movements: EscrowMovement[];
}

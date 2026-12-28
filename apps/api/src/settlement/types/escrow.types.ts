/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import type { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import type {
	Abi,
	Address,
	ContractEventName,
	ContractFunctionArgs,
	GetContractEventsReturnType,
	Hex,
} from 'viem';
import type { SETTLEMENT_CONTRACTS_ABI } from '../constants/escrow.constants';
import type { EscrowBucket } from '../enums/escrow/escrow-bucket.enum';
import type { SettlementContract } from '../enums/settlement-contract.enum';

type EscrowAbi = typeof snapflowEscrowAbi;

type RouterAbi = typeof snapflowDepositRouterAbi;

type PayoutsAbi = typeof snapflowSupplierPayoutsAbi;

type SettlementContractsAbi = typeof SETTLEMENT_CONTRACTS_ABI;

type ContractLog<ContractAbi extends Abi> = GetContractEventsReturnType<
	ContractAbi,
	undefined,
	true,
	bigint,
	bigint
>[number];

export type EscrowEventKind = ContractEventName<SettlementContractsAbi>;

export type EscrowLog = ContractLog<EscrowAbi>;

export type RouterLog = ContractLog<RouterAbi>;

export type PayoutsLog = ContractLog<PayoutsAbi>;

export type EscrowLogOf<Kind extends EscrowLog['eventName']> = Extract<
	EscrowLog,
	{ eventName: Kind }
>;

export type RouterLogOf<Kind extends RouterLog['eventName']> = Extract<
	RouterLog,
	{ eventName: Kind }
>;

export type PayoutsLogOf<Kind extends PayoutsLog['eventName']> = Extract<
	PayoutsLog,
	{ eventName: Kind }
>;

export type SettlementLog =
	| { contract: typeof SettlementContract.ESCROW; log: EscrowLog }
	| { contract: typeof SettlementContract.ROUTER; log: RouterLog }
	| { contract: typeof SettlementContract.PAYOUTS; log: PayoutsLog };

export type AnySettlementLog = SettlementLog['log'];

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

export interface SettlementContractIdentity extends EscrowIdentity {
	contract: SettlementContract;
	deploymentBlock: bigint;
}

export interface EscrowMovement {
	from: EscrowBucket;
	to: EscrowBucket;
	amount: string;
}

export interface ProjectedSettlementEvent {
	customerAddress: Address | null;
	hostAddress: Address | null;
	channelId: Hex | null;
	movements: EscrowMovement[];
}

export interface EscrowProjectionContext {
	manager: EntityManager;
	escrow: EscrowIdentity;
	blockTimestamp: Date;
	unfrozenAt: () => Promise<bigint>;
}

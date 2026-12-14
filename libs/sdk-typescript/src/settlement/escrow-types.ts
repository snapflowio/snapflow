/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
	SignerScope,
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import type {
	ContractFunctionArgs,
	ContractFunctionName,
	ContractFunctionReturnType,
} from 'viem';

type EscrowAbi = typeof snapflowEscrowAbi;

type RouterAbi = typeof snapflowDepositRouterAbi;

type EscrowWriteArgs<
	name extends ContractFunctionName<EscrowAbi, 'nonpayable'>,
> = ContractFunctionArgs<EscrowAbi, 'nonpayable', name>;

type RouterWriteArgs<
	name extends ContractFunctionName<RouterAbi, 'nonpayable'>,
> = ContractFunctionArgs<RouterAbi, 'nonpayable', name>;

export type AutoTopUpState = ContractFunctionReturnType<
	RouterAbi,
	'view',
	'autoTopUpOf'
>;

type SetAutoTopUpArgs = RouterWriteArgs<'setAutoTopUp'>;

export interface EscrowAutoTopUpLimits {
	amount: SetAutoTopUpArgs[1];
	threshold: SetAutoTopUpArgs[2];
	maxRelayFee: SetAutoTopUpArgs[3];
	minInterval: SetAutoTopUpArgs[4];
}

export type AutoSweepState = ContractFunctionReturnType<
	RouterAbi,
	'view',
	'autoSweepOf'
>;

type SetAutoSweepArgs = RouterWriteArgs<'setAutoSweep'>;

export interface EscrowAutoSweepLimits {
	reserve: SetAutoSweepArgs[0];
	minAmount: SetAutoSweepArgs[1];
	maxRelayFee: SetAutoSweepArgs[2];
}

export type SignerLimitRaise = Omit<SignerScope, 'host'>;

type AuthorizeSignerArgs = EscrowWriteArgs<'authorizeSigner'>;

export interface SignerAuthorization {
	signer: AuthorizeSignerArgs[0];
	scope: SignerScope;
	proofDeadline: AuthorizeSignerArgs[2];
	proof: AuthorizeSignerArgs[3];
}

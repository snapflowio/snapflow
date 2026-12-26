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
	ContractFunctionArgs,
	ContractFunctionName,
	ContractFunctionReturnType,
} from 'viem';
import type { snapflowSupplierPayoutsAbi } from '../generated/snapflow-supplier-payouts.abi';

type PayoutsAbi = typeof snapflowSupplierPayoutsAbi;

type PayoutsView<Name extends ContractFunctionName<PayoutsAbi, 'view'>> =
	ContractFunctionReturnType<PayoutsAbi, 'view', Name>;

type PayoutsWriteArgs<
	Name extends ContractFunctionName<PayoutsAbi, 'nonpayable'>,
> = ContractFunctionArgs<PayoutsAbi, 'nonpayable', Name>;

export type HostEarnings = PayoutsView<'hostEarningsOf'>;

export type PayoutPin = PayoutsView<'payoutOf'>;

export type PostingLimit = PayoutsView<'postingLimit'>;

export type Posting = PayoutsWriteArgs<'postEarnings'>[0][number];

export type ReductionReasonValue = PayoutsWriteArgs<'reduceLocked'>[2];

export const ReductionReason = {
	FailedSupply: 0,
	Fraud: 1,
	PaymentReversed: 2,
	MeteringError: 3,
	SanctionsBlock: 4,
} as const satisfies Record<string, ReductionReasonValue>;

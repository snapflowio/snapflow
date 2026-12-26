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
import {
	type HostEarnings,
	type HostWithdrawal,
	type PayoutPin,
	type PayoutsDomain,
	payoutsDomain,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import {
	type Address,
	type ContractFunctionArgs,
	type ContractFunctionName,
	type EncodeFunctionDataParameters,
	encodeFunctionData,
	type Hex,
	type TransactionReceipt,
} from 'viem';
import {
	type EscrowClients,
	type EscrowExecutor,
	type EscrowExecutorClients,
	type EscrowPublicClient,
	executorFor,
	lastReceipt,
	readChain,
} from './escrow-transaction';

type PayoutsAbi = typeof snapflowSupplierPayoutsAbi;
type PayoutsWriteName = ContractFunctionName<PayoutsAbi, 'nonpayable'>;

export type SupplierPayoutsOptions = { payoutsAddress: Address } & (
	| EscrowClients
	| EscrowExecutorClients
);

export class SupplierPayouts {
	public readonly payoutsAddress: Address;
	private readonly publicClient: EscrowPublicClient;
	private readonly executor: EscrowExecutor;

	constructor(options: SupplierPayoutsOptions) {
		this.payoutsAddress = options.payoutsAddress;
		this.publicClient = options.publicClient;
		this.executor = executorFor(options);
	}

	public get chainId(): number {
		return this.publicClient.chain.id;
	}

	public get account(): Address {
		return this.executor.account;
	}

	public get domain(): PayoutsDomain {
		return payoutsDomain(this.chainId, this.payoutsAddress);
	}

	public earningsOf(host: Address): Promise<HostEarnings> {
		return readChain(() =>
			this.publicClient.readContract({
				...this.contract,
				functionName: 'hostEarningsOf',
				args: [host],
			})
		);
	}

	public payoutOf(host: Address): Promise<PayoutPin> {
		return readChain(() =>
			this.publicClient.readContract({
				...this.contract,
				functionName: 'payoutOf',
				args: [host],
			})
		);
	}

	public nonceOf(host: Address): Promise<bigint> {
		return readChain(() =>
			this.publicClient.readContract({
				...this.contract,
				functionName: 'nonces',
				args: [host],
			})
		);
	}

	public withdraw(host: Address): Promise<TransactionReceipt> {
		return this.send('withdrawHost', [host]);
	}

	public withdrawWithSig(
		withdrawal: HostWithdrawal,
		signature: Hex
	): Promise<TransactionReceipt> {
		return this.send('withdrawHostWithSig', [withdrawal, signature]);
	}

	public cancelPayoutChange(host: Address): Promise<TransactionReceipt> {
		return this.send('cancelPayoutChange', [host]);
	}

	private get contract() {
		return {
			address: this.payoutsAddress,
			abi: snapflowSupplierPayoutsAbi,
		} as const;
	}

	private async send<const functionName extends PayoutsWriteName>(
		functionName: functionName,
		args: ContractFunctionArgs<PayoutsAbi, 'nonpayable', functionName>
	): Promise<TransactionReceipt> {
		const data = encodeFunctionData({
			abi: snapflowSupplierPayoutsAbi,
			functionName,
			args,
		} as EncodeFunctionDataParameters);
		return lastReceipt(
			await this.executor.execute([
				{ to: this.payoutsAddress, data, abi: snapflowSupplierPayoutsAbi },
			])
		);
	}
}

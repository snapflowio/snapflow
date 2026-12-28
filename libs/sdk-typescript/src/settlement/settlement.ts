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
	createDelegatedSigner,
	type GetHostDailyEarningsData,
	getEscrowAccount,
	getEscrowPendingChanges,
	getHostDailyEarnings,
	getHostEarnings,
	getPaymentChannel,
	getPublicConfig,
	getVoucherDelegation,
	type ListEscrowEventsData,
	type ListHostOffsetsData,
	type ListHostPostingsData,
	type ListHostReductionsData,
	type ListHostWithdrawalsData,
	listAutoTopUps,
	listEscrowEvents,
	listHostOffsets,
	listHostPostings,
	listHostReductions,
	listHostWithdrawals,
	type PublicSettlementConfig,
} from '@snapflow/api-client';
import type { SignerScope } from '@snapflow/contracts/escrow';
import {
	type Address,
	getAddress,
	type Hash,
	type TransactionReceipt,
} from 'viem';
import {
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { SnapflowValidationError } from '../errors/snapflow-error';
import {
	assertDelegationFor,
	delegatedSignerAuthorizationFrom,
} from './delegation';
import { Escrow } from './escrow';
import type {
	EscrowClients,
	EscrowExecutorClients,
} from './escrow-transaction';
import type { SignerAuthorization } from './escrow-types';
import { AutoTopUp, EscrowDeposit } from './settlement-records';
import { SupplierPayouts } from './supplier-payouts';

export interface DelegatedPaymentsSetup {
	deposit?: bigint;
	signerScope?: Partial<SignerScope>;
}

export class SettlementService extends ApiResource {
	public escrowAccount(options?: RequestOptions) {
		return this.request(getEscrowAccount, {}, options);
	}

	public hostEarnings(options?: RequestOptions) {
		return this.request(getHostEarnings, {}, options);
	}

	public voucherDelegation(options?: RequestOptions) {
		return this.request(getVoucherDelegation, {}, options);
	}

	public async settlementConfig(
		options?: RequestOptions
	): Promise<PublicSettlementConfig> {
		const config = await this.request(getPublicConfig, {}, options);
		return config.settlement;
	}

	public channel(options?: RequestOptions) {
		return this.request(getPaymentChannel, {}, options);
	}

	public deposit(transactionHash: Hash): EscrowDeposit {
		return new EscrowDeposit(this.context, transactionHash);
	}

	public pendingChanges(options?: RequestOptions) {
		return this.request(getEscrowPendingChanges, {}, options);
	}

	public events(
		query: ListQueryOf<ListEscrowEventsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listEscrowEvents, { query: { ...query, cursor } }, options)
		);
	}

	public hostEarningsDaily(
		query: QueryOf<GetHostDailyEarningsData> = {},
		options?: RequestOptions
	) {
		return this.request(getHostDailyEarnings, { query }, options);
	}

	public hostPostings(
		query: ListQueryOf<ListHostPostingsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listHostPostings, { query: { ...query, cursor } }, options)
		);
	}

	public hostReductions(
		query: ListQueryOf<ListHostReductionsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listHostReductions, { query: { ...query, cursor } }, options)
		);
	}

	public hostOffsets(
		query: ListQueryOf<ListHostOffsetsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(listHostOffsets, { query: { ...query, cursor } }, options)
		);
	}

	public hostWithdrawals(
		query: ListQueryOf<ListHostWithdrawalsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listHostWithdrawals,
				{ query: { ...query, cursor } },
				options
			)
		);
	}

	public autoTopUps(options?: RequestOptions) {
		return this.request(listAutoTopUps, {}, options);
	}

	public autoTopUp(payerAddress: Address): AutoTopUp {
		return new AutoTopUp(this.context, payerAddress);
	}

	public async escrow(
		clients: EscrowClients | EscrowExecutorClients,
		options?: RequestOptions
	): Promise<Escrow> {
		const config = await this.chainConfig(clients, options);
		return new Escrow({
			...clients,
			escrowAddress: getAddress(config.escrowAddress),
			depositRouterAddress: getAddress(config.depositRouterAddress),
			usdcAddress: getAddress(config.usdcAddress),
		});
	}

	public async supplierPayouts(
		clients: EscrowClients | EscrowExecutorClients,
		options?: RequestOptions
	): Promise<SupplierPayouts> {
		const config = await this.chainConfig(clients, options);
		return new SupplierPayouts({
			...clients,
			payoutsAddress: getAddress(config.supplierPayoutsAddress),
		});
	}

	public async delegatedSignerAuthorization(
		escrow: Escrow,
		scope: Partial<SignerScope> = {},
		options?: RequestOptions
	): Promise<SignerAuthorization> {
		assertDelegationFor(await this.voucherDelegation(options), escrow);
		const signer = await this.request(createDelegatedSigner, {}, options);
		return delegatedSignerAuthorizationFrom(signer, scope);
	}

	public async authorizeDelegatedSigner(
		escrow: Escrow,
		scope: Partial<SignerScope> = {},
		options?: RequestOptions
	): Promise<TransactionReceipt> {
		return escrow.authorizeSigner(
			await this.delegatedSignerAuthorization(escrow, scope, options)
		);
	}

	public async setUpDelegatedPayments(
		escrow: Escrow,
		setup: DelegatedPaymentsSetup = {},
		options?: RequestOptions
	): Promise<Hash[]> {
		return escrow.depositAndAuthorize({
			deposit: setup.deposit,
			signers: [
				await this.delegatedSignerAuthorization(
					escrow,
					setup.signerScope,
					options
				),
			],
		});
	}

	private async chainConfig(
		clients: EscrowClients | EscrowExecutorClients,
		options?: RequestOptions
	): Promise<PublicSettlementConfig> {
		const config = await this.settlementConfig(options);
		if (clients.publicClient.chain.id !== config.chainId) {
			throw new SnapflowValidationError(
				`Snapflow settles on chain ${config.chainId}, not ${clients.publicClient.chain.id}`
			);
		}
		return config;
	}
}

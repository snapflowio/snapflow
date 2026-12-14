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
	type AutoTopUp,
	type AutoTopUps,
	createDelegatedSigner,
	type EscrowAccount,
	getEscrowAccount,
	getHostEscrowBalance,
	getPaymentChannel,
	getPublicConfig,
	getVoucherDelegation,
	type HostEscrowBalance,
	type ListPaymentChannelsData,
	listAutoTopUps,
	listPaymentChannels,
	type PaymentChannel,
	type PaymentChannelPage,
	type PublicSettlementConfig,
	type UpdateAutoTopUp,
	updateAutoTopUp,
	type VoucherDelegation,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import type { SignerScope } from '@snapflow/contracts/escrow';
import {
	type Address,
	getAddress,
	type Hash,
	type TransactionReceipt,
} from 'viem';
import { SnapflowValidationError } from './errors/snapflow-error';
import {
	assertDelegationFor,
	delegatedSignerAuthorizationFrom,
} from './settlement/delegation';
import { Escrow } from './settlement/escrow';
import type {
	EscrowClients,
	EscrowExecutorClients,
} from './settlement/escrow-transaction';
import type { SignerAuthorization } from './settlement/escrow-types';

export type PaymentChannelQuery = NonNullable<ListPaymentChannelsData['query']>;

export interface DelegatedPaymentsSetup {
	deposit?: bigint;
	signerScope?: Partial<SignerScope>;
}

export class SettlementService {
	constructor(private readonly client: Client) {}

	public async escrowAccount(): Promise<EscrowAccount> {
		const response = await getEscrowAccount({ client: this.client });
		return response.data;
	}

	public async hostBalance(): Promise<HostEscrowBalance> {
		const response = await getHostEscrowBalance({ client: this.client });
		return response.data;
	}

	public async voucherDelegation(): Promise<VoucherDelegation> {
		const response = await getVoucherDelegation({ client: this.client });
		return response.data;
	}

	public async settlementConfig(): Promise<PublicSettlementConfig> {
		const response = await getPublicConfig({ client: this.client });
		return response.data.settlement;
	}

	public async channels(
		query: PaymentChannelQuery = {}
	): Promise<PaymentChannelPage> {
		const response = await listPaymentChannels({ client: this.client, query });
		return response.data;
	}

	public async channel(paymentChannelId: string): Promise<PaymentChannel> {
		const response = await getPaymentChannel({
			client: this.client,
			path: { paymentChannelId },
		});
		return response.data;
	}

	public async autoTopUps(): Promise<AutoTopUps> {
		const response = await listAutoTopUps({ client: this.client });
		return response.data;
	}

	public async updateAutoTopUp(
		payerAddress: Address,
		settings: UpdateAutoTopUp
	): Promise<AutoTopUp> {
		const response = await updateAutoTopUp({
			client: this.client,
			path: { payerAddress },
			body: settings,
		});
		return response.data;
	}

	public async escrow(
		clients: EscrowClients | EscrowExecutorClients
	): Promise<Escrow> {
		const config = await this.settlementConfig();
		if (clients.publicClient.chain.id !== config.chainId) {
			throw new SnapflowValidationError(
				`Snapflow settles on chain ${config.chainId}, not ${clients.publicClient.chain.id}`
			);
		}
		return new Escrow({
			...clients,
			escrowAddress: getAddress(config.escrowAddress),
			depositRouterAddress: getAddress(config.depositRouterAddress),
			usdcAddress: getAddress(config.usdcAddress),
		});
	}

	public async delegatedSignerAuthorization(
		escrow: Escrow,
		scope: Partial<SignerScope> = {}
	): Promise<SignerAuthorization> {
		assertDelegationFor(await this.voucherDelegation(), escrow);
		const response = await createDelegatedSigner({ client: this.client });
		return delegatedSignerAuthorizationFrom(response.data, scope);
	}

	public async authorizeDelegatedSigner(
		escrow: Escrow,
		scope: Partial<SignerScope> = {}
	): Promise<TransactionReceipt> {
		return escrow.authorizeSigner(
			await this.delegatedSignerAuthorization(escrow, scope)
		);
	}

	public async setUpDelegatedPayments(
		escrow: Escrow,
		setup: DelegatedPaymentsSetup = {}
	): Promise<Hash[]> {
		return escrow.depositAndAuthorize({
			deposit: setup.deposit,
			signers: [
				await this.delegatedSignerAuthorization(escrow, setup.signerScope),
			],
		});
	}
}

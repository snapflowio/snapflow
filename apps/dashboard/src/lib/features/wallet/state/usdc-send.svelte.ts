/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import type { ContractCall, PreparedWalletCall } from '@snapflow/sdk';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type Address,
	encodeFunctionData,
	getAddress,
	isAddress,
	isAddressEqual,
	zeroAddress,
} from 'viem';
import {
	prepareUsdcSendMutationOptions,
	sendUsdcMutationOptions,
} from '#lib/api/settlement/team-wallet.ts';
import { walletTransactionsQueryOptions } from '#lib/api/settlement/team-wallet-queries.ts';
import { paymentWalletsQueryOptions } from '#lib/api/settlement/wallets.ts';
import { lookalikeAddress } from '#lib/features/earnings/lib/similar-address.ts';
import { walletTransferRecipients } from '#lib/features/wallet/lib/wallet-call.ts';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { usdcAmountError, usdcInputUnits } from '#lib/utils/usd.ts';

const INVALID_RECIPIENT_MESSAGE = 'Enter an address that starts with 0x.';
const MISTYPED_RECIPIENT_MESSAGE =
	'This address has a typing error. Copy it again.';
const ZERO_RECIPIENT_MESSAGE = 'This address cannot receive USDC.';
const OWN_ADDRESS_MESSAGE = 'This is the team wallet’s own address.';
const ABOVE_BALANCE_MESSAGE = 'This is more USDC than the wallet holds.';

export class UsdcSend {
	readonly #walletOf: () => TeamWalletState;
	#withdrawal = $state.raw<(() => bigint) | null>(null);
	recipient = $state('');
	amount = $state('');
	prepared = $state.raw<PreparedWalletCall | null>(null);

	readonly preparation = createMutation(() => prepareUsdcSendMutationOptions());
	readonly mutation = createMutation(() =>
		sendUsdcMutationOptions(this.#withdrawal !== null)
	);
	readonly #wallet = $derived.by(() => this.#walletOf());
	readonly #transactions = createQuery(() => walletTransactionsQueryOptions());
	readonly #paymentWallets = createQuery(() => paymentWalletsQueryOptions());

	readonly #trimmedRecipient = $derived(this.recipient.trim());
	readonly recipientError = $derived.by(() => {
		if (this.#trimmedRecipient === '') return null;
		if (!isAddress(this.#trimmedRecipient)) {
			return isAddress(this.#trimmedRecipient, { strict: false })
				? MISTYPED_RECIPIENT_MESSAGE
				: INVALID_RECIPIENT_MESSAGE;
		}
		if (isAddressEqual(this.#trimmedRecipient, zeroAddress)) {
			return ZERO_RECIPIENT_MESSAGE;
		}
		const own = this.#wallet.address;
		return own && isAddressEqual(own, this.#trimmedRecipient)
			? OWN_ADDRESS_MESSAGE
			: null;
	});
	readonly checksummedRecipient: Address | null = $derived(
		this.recipientError === null && isAddress(this.#trimmedRecipient)
			? getAddress(this.#trimmedRecipient)
			: null
	);
	readonly lookalike: string | null = $derived.by(() => {
		if (this.checksummedRecipient === null) return null;
		const anchors = [
			...walletTransferRecipients(
				this.#transactions.data ?? [],
				this.#wallet.settlement
			),
			...(this.#paymentWallets.data ?? []).map((wallet) => wallet.address),
		];
		return lookalikeAddress(this.checksummedRecipient, anchors);
	});
	readonly units = $derived(
		this.#withdrawal ? this.#withdrawal() : usdcInputUnits(this.amount)
	);
	readonly amountError = $derived(
		this.#withdrawal
			? null
			: usdcAmountError(
					this.amount,
					this.#wallet.balance.data,
					ABOVE_BALANCE_MESSAGE
				)
	);
	readonly pending = $derived(
		this.preparation.isPending || this.mutation.isPending
	);
	readonly feeMicroUsd = $derived(
		this.prepared?.transaction.feeMicroUsd ?? null
	);
	readonly ready = $derived(
		this.#wallet.recoveryActive &&
			this.#wallet.signing !== null &&
			this.#trimmedRecipient !== '' &&
			this.recipientError === null &&
			this.units !== null &&
			this.amountError === null &&
			!this.pending
	);

	constructor(
		wallet: () => TeamWalletState,
		withdrawal: (() => bigint) | null = null
	) {
		this.#walletOf = wallet;
		this.#withdrawal = withdrawal;
	}

	#before(): ContractCall[] {
		if (!this.#withdrawal) return [];
		return [
			{
				to: getAddress(this.#wallet.settlement.escrowAddress),
				data: encodeFunctionData({
					abi: snapflowEscrowAbi,
					functionName: 'completeWithdrawal',
				}),
			},
		];
	}

	review = (): void => {
		const signing = this.#wallet.signing;
		if (!(this.ready && signing && this.units !== null)) return;
		this.preparation.mutate(
			{
				target: signing.target,
				usdcAddress: getAddress(this.#wallet.settlement.usdcAddress),
				recipient: getAddress(this.#trimmedRecipient),
				amount: this.units,
				before: this.#before(),
			},
			{
				onSuccess: (prepared) => {
					this.prepared = prepared;
				},
			}
		);
	};

	confirm = (onSent?: () => void): void => {
		const signing = this.#wallet.signing;
		const prepared = this.prepared;
		if (!(signing && prepared) || this.mutation.isPending) return;
		this.mutation.mutate(
			{ prepared, signer: signing.signer },
			{
				onSuccess: () => {
					this.recipient = '';
					this.amount = '';
					onSent?.();
				},
				onSettled: () => {
					this.prepared = null;
				},
			}
		);
	};

	cancel = (): void => {
		if (this.mutation.isPending) return;
		this.prepared = null;
	};
}

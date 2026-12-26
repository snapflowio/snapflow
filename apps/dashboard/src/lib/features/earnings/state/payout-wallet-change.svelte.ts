/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EscrowEventKind,
	type PaymentWallet,
	SettlementParty,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import { recentEscrowEventsQueryOptions } from '#lib/api/settlement/escrow.ts';
import { linkPaymentWalletMutationOptions } from '#lib/api/settlement/wallets.ts';
import {
	lookalikeAddress,
	payoutAddressHistory,
} from '#lib/features/earnings/lib/similar-address.ts';
import { sameAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';

const HISTORY_EVENTS_LIMIT = 50;
const SAME_WALLET_MESSAGE = 'This is already your payout wallet';
const CONNECT_FIRST_MESSAGE = 'Connect a browser wallet first';

export class PayoutWalletChange {
	readonly #current: () => PaymentWallet | undefined;
	readonly connected = new ConnectedWallet();
	readonly #link = createMutation(() =>
		quietMutation(linkPaymentWalletMutationOptions())
	);
	readonly #history = createQuery(() =>
		recentEscrowEventsQueryOptions({
			limit: HISTORY_EVENTS_LIMIT,
			role: SettlementParty.Host,
			kind: [EscrowEventKind.PayoutAddressSet],
		})
	);

	readonly current = $derived.by(() => this.#current());
	readonly candidate: string | null = $derived(this.connected.address ?? null);
	readonly wrongChain = $derived(
		this.connected.connected && !this.connected.onSettlementChain
	);
	readonly chooseError: string | null = $derived.by(() => {
		if (!this.candidate) return CONNECT_FIRST_MESSAGE;
		if (sameAddress(this.candidate, this.current?.address)) {
			return SAME_WALLET_MESSAGE;
		}
		return null;
	});
	readonly canContinue = $derived(
		this.chooseError === null && !this.wrongChain
	);
	readonly lookalike: string | null = $derived.by(() => {
		if (!this.candidate) return null;
		const anchors = [
			...(this.current ? [this.current.address] : []),
			...payoutAddressHistory(this.#history.data?.items ?? []),
		];
		return lookalikeAddress(this.candidate, anchors);
	});

	constructor(current: () => PaymentWallet | undefined) {
		this.#current = current;
	}

	confirm = async (): Promise<void> => {
		if (!this.canContinue) return;
		const wallet = await this.connected.walletClient();
		await this.#link.mutateAsync(wallet);
	};
}

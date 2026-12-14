/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address } from 'viem';
import type { EscrowFunderSource } from '#lib/api/settlement/escrow-writes.ts';
import { sameAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import type { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import {
	MemberKeyState,
	type TeamWalletState,
} from '#lib/features/wallet/state/team-wallet.svelte.ts';

export const FundingPayer = {
	Safe: 'safe',
	Connected: 'connected',
} as const;

export type FundingPayer = (typeof FundingPayer)[keyof typeof FundingPayer];

const MANAGE_BILLING_HINT = 'Ask a member who manages billing to change this.';
const NO_WALLET_HINT = 'Create the team wallet first.';
const KEY_HINTS = {
	[MemberKeyState.None]:
		'Your passkey is not a key on the team wallet yet. Request one from Wallet.',
	[MemberKeyState.Pending]:
		'Your key on the team wallet is waiting for a team admin to approve it.',
	[MemberKeyState.Removing]: 'Your key on the team wallet is being removed.',
	[MemberKeyState.Active]: null,
} as const satisfies Record<MemberKeyState, string | null>;

export const FUNDING_PAYER_LABELS = {
	[FundingPayer.Safe]: 'Snapflow wallet',
	[FundingPayer.Connected]: 'Connected wallet',
} as const satisfies Record<FundingPayer, string>;

export class FundingSource {
	readonly #walletOf: () => TeamWalletState;
	readonly #connectedOf: () => ConnectedWallet;
	readonly #wallet = $derived.by(() => this.#walletOf());
	readonly #connected = $derived.by(() => this.#connectedOf());

	readonly customer: Address | null = $derived(this.#wallet.address);
	readonly canSign = $derived(this.#wallet.signing !== null);
	readonly relayingTransactionId: string | null = $derived(
		this.#wallet.relay.transactionId
	);
	readonly hint: string | null = $derived.by(() => {
		if (!this.customer) return NO_WALLET_HINT;
		if (this.canSign) return null;
		return KEY_HINTS[this.#wallet.keyState];
	});

	constructor(wallet: () => TeamWalletState, connected: () => ConnectedWallet) {
		this.#walletOf = wallet;
		this.#connectedOf = connected;
	}

	get connected(): ConnectedWallet {
		return this.#connected;
	}

	hintFor = (canManage: boolean): string | null =>
		canManage ? this.hint : MANAGE_BILLING_HINT;

	readonly funder: EscrowFunderSource = () => this.#wallet.escrowFunder();

	payerAddress = (payer: FundingPayer): Address | null =>
		payer === FundingPayer.Safe
			? this.customer
			: (this.#connected.address ?? null);

	payerReason = (payer: FundingPayer): string | null => {
		if (payer === FundingPayer.Safe) return this.hint;
		if (!this.customer) return NO_WALLET_HINT;
		if (!this.#connected.connected) return 'Connect a browser wallet first.';
		if (!this.#connected.onSettlementChain) {
			return `Switch the connected wallet to ${this.#connected.networkName}.`;
		}
		return sameAddress(this.#connected.address, this.customer)
			? 'Connect a wallet other than the team wallet.'
			: null;
	};

	payerFunder = (payer: FundingPayer): EscrowFunderSource =>
		payer === FundingPayer.Safe
			? this.funder
			: () => this.#connected.escrowFunder();

	controlsPayer = (address: string): FundingPayer | null => {
		if (sameAddress(address, this.customer)) {
			return this.canSign ? FundingPayer.Safe : null;
		}
		return this.#connected.ready && this.#connected.controls(address)
			? FundingPayer.Connected
			: null;
	};
}

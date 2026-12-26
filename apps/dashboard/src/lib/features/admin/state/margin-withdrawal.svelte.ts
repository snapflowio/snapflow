/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AdminSettlementMargin } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	prepareMarginWithdrawalMutationOptions,
	withdrawMarginMutationOptions,
} from '#lib/api/admin/settlement.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import { safeSignersQueryOptions } from '#lib/api/settlement/safe-batch.ts';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';

const SINGLE_SIGNER = 1n;
const BATCH_FILE_PREFIX = 'fee-withdrawal';
const ABOVE_WITHDRAWABLE = 'This is more than can be withdrawn.';
const AMOUNT_REQUIRED = 'Enter an amount above zero.';

export class MarginWithdrawal {
	readonly #marginOf: () => AdminSettlementMargin;
	readonly connected = new ConnectedWallet();
	readonly #prepare = createMutation(() =>
		prepareMarginWithdrawalMutationOptions()
	);
	readonly #withdraw = createMutation(() => withdrawMarginMutationOptions());
	readonly #margin = $derived.by(() => this.#marginOf());
	readonly treasury = $derived(this.#margin.treasuryAddress);
	readonly maximum = $derived(BigInt(this.#margin.withdrawableMicroUsd));
	readonly signers;
	#everything = $state(true);
	#entered = $state<bigint | null>(null);

	readonly amountError = $derived.by(() => {
		const amount = this.amount;
		if (amount === null) return null;
		if (amount === 0n) return AMOUNT_REQUIRED;
		return amount > this.maximum ? ABOVE_WITHDRAWABLE : null;
	});
	readonly amountReady = $derived(
		this.amount !== null && this.amountError === null
	);
	readonly needsMoreSigners = $derived.by(() => {
		const signers = this.signers.data;
		return signers !== undefined && signers.threshold > SINGLE_SIGNER;
	});
	readonly isOwner = $derived.by(
		() => this.signers.data?.owners.some(this.connected.controls) ?? false
	);
	readonly ready = $derived(
		this.amountReady &&
			this.connected.ready &&
			this.isOwner &&
			!this.needsMoreSigners
	);
	readonly pending = $derived(
		this.#prepare.isPending || this.#withdraw.isPending
	);

	constructor(margin: () => AdminSettlementMargin) {
		this.#marginOf = margin;
		const { settlement } = getPublicConfig();
		this.signers = createQuery(() =>
			safeSignersQueryOptions(settlement, this.treasury)
		);
	}

	get amount(): bigint | null {
		return this.#everything ? this.maximum : this.#entered;
	}

	set amount(amount: bigint | null) {
		this.#everything = false;
		this.#entered = amount;
	}

	get #requested(): string | undefined {
		return this.#everything ? undefined : this.#entered?.toString();
	}

	withdrawAll = (): void => {
		this.#everything = true;
	};

	download = (): void => {
		if (!this.amountReady || this.pending) return;
		this.#prepare.mutate(this.#requested, {
			onSuccess: (batch) =>
				downloadJson(batch, `${BATCH_FILE_PREFIX}-${batch.createdAt}`),
		});
	};

	submit = (onSent: () => void): void => {
		if (!this.ready || this.pending) return;
		this.#withdraw.mutate(
			{
				amountMicroUsd: this.#requested,
				funder: this.connected.escrowFunder,
			},
			{ onSuccess: onSent }
		);
	};
}

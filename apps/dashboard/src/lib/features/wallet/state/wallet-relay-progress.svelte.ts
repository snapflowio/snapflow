/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WalletTransaction } from '@snapflow/api-client';
import type {
	EscrowExecutor,
	PreparedWalletCall,
	WalletFeeConfirmation,
} from '@snapflow/sdk';
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import {
	isSettledWalletTransaction,
	walletTransactionQueryOptions,
} from '#lib/api/settlement/team-wallet-queries.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import type { ToastInput } from '#lib/components/ui/toast/toast-model.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	relayToast,
	SIGNING_TOAST,
} from '#lib/features/wallet/lib/wallet-relay-toast.ts';
import type { SettlementChainId } from '#lib/integrations/wallet/wallet-networks.ts';

export class WalletRelayProgress {
	readonly #chainId: SettlementChainId;
	readonly #confirmFee: WalletFeeConfirmation;
	#toastId: string | null = null;
	#dismissed = false;
	transactionId = $state<string | null>(null);
	readonly #transaction = createQuery(() =>
		walletTransactionQueryOptions(this.transactionId)
	);

	constructor(chainId: SettlementChainId, confirmFee: WalletFeeConfirmation) {
		this.#chainId = chainId;
		this.#confirmFee = confirmFee;
		watch(
			() => this.#transaction.data,
			(transaction) => {
				if (transaction?.id === this.transactionId) this.#track(transaction);
			}
		);
		$effect(() => () => this.#finish());
	}

	confirmFee = async (prepared: PreparedWalletCall): Promise<boolean> => {
		const approved = await this.#confirmFee(prepared);
		if (approved) this.#show(SIGNING_TOAST);
		return approved;
	};

	submitted = (transaction: WalletTransaction): void => {
		this.transactionId = transaction.id;
		this.#track(transaction);
	};

	tracked = (executor: EscrowExecutor): EscrowExecutor => ({
		account: executor.account,
		chainId: executor.chainId,
		execute: async (steps) => {
			try {
				return await executor.execute(steps);
			} finally {
				this.#finish();
			}
		},
	});

	#track(transaction: WalletTransaction): void {
		if (isSettledWalletTransaction(transaction)) {
			this.#finish();
			return;
		}
		this.#show(relayToast(this.#chainId, transaction));
	}

	#show(input: ToastInput): void {
		if (this.#dismissed || modals.shown) return;
		if (this.#toastId === null) {
			this.#toastId = toast(input);
			return;
		}
		if (toast.update(this.#toastId, input)) return;
		this.#toastId = null;
		this.#dismissed = true;
	}

	#finish(): void {
		if (this.#toastId !== null) toast.dismiss(this.#toastId);
		this.#toastId = null;
		this.transactionId = null;
		this.#dismissed = false;
	}
}

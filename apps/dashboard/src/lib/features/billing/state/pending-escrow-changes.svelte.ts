/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EscrowAccount,
	type EscrowPendingChanges,
	PendingWithdrawalChangeKind,
} from '@snapflow/api-client';
import {
	type Mutation,
	type MutationStatus,
	useMutationState,
} from '@tanstack/svelte-query';
import { watch } from 'runed';
import { SvelteSet } from 'svelte/reactivity';
import {
	ESCROW_DEPOSIT_MUTATION_KEY,
	ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY,
	ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY,
	ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY,
} from '#lib/api/settlement/escrow.ts';
import type {
	EscrowAmount,
	EscrowDepositFor,
	EscrowSubmission,
} from '#lib/api/settlement/escrow-writes.ts';
import {
	hashKey,
	type LocalEscrowActivity,
	type LocalEscrowChange,
	sameHash,
} from '#lib/features/billing/lib/escrow/pending-escrow.ts';

type EscrowWrite<Data, Variables> = Mutation<Data, Error, Variables, unknown>;

type IndexedAccount = Pick<
	EscrowAccount,
	'indexedThroughBlock' | 'pendingMicroUsd'
>;

const SUCCESS: MutationStatus = 'success';
const PENDING: MutationStatus = 'pending';

function confirmedChange(
	submission: EscrowSubmission | undefined,
	variables: EscrowAmount | undefined
): LocalEscrowChange | null {
	const receipt = submission?.receipt;
	return receipt && variables
		? {
				transactionHash: receipt.transactionHash,
				amount: variables.amount,
				blockNumber: receipt.blockNumber,
			}
		: null;
}

function submittedChange(
	submission: EscrowSubmission | undefined,
	variables: EscrowAmount | undefined
): LocalEscrowChange | null {
	const transactionHash = submission?.transactionHash;
	return transactionHash && variables
		? {
				transactionHash,
				amount: variables.amount,
				blockNumber: submission?.receipt?.blockNumber ?? null,
			}
		: null;
}

function unindexed(
	changes: readonly (LocalEscrowChange | null)[],
	account: IndexedAccount | undefined
): LocalEscrowChange[] {
	const indexed = account?.indexedThroughBlock ?? null;
	return changes.filter(
		(change): change is LocalEscrowChange =>
			change !== null &&
			(indexed === null ||
				change.blockNumber === null ||
				BigInt(indexed) < change.blockNumber)
	);
}

function withdrawalObserved(
	change: LocalEscrowChange,
	account: IndexedAccount | undefined,
	observed: EscrowPendingChanges | undefined
): boolean {
	if (account && BigInt(account.pendingMicroUsd) > 0n) return true;
	return (
		observed?.withdrawalChanges.some(
			(observedChange) =>
				observedChange.kind ===
					PendingWithdrawalChangeKind.WithdrawalRequested &&
				sameHash(observedChange.transactionHash, change.transactionHash)
		) ?? false
	);
}

export class PendingEscrowChanges implements LocalEscrowActivity {
	readonly #account: () => IndexedAccount | undefined;
	readonly #observed: () => EscrowPendingChanges | undefined;
	readonly #settledWithdrawals = new SvelteSet<string>();
	readonly #deposits = useMutationState<
		LocalEscrowChange | null,
		EscrowWrite<EscrowSubmission, EscrowDepositFor>
	>({
		filters: { mutationKey: ESCROW_DEPOSIT_MUTATION_KEY, status: SUCCESS },
		select: ({ state }) => confirmedChange(state.data, state.variables),
	});
	readonly #withdrawals = useMutationState<
		LocalEscrowChange | null,
		EscrowWrite<EscrowSubmission, EscrowAmount>
	>({
		filters: {
			mutationKey: ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY,
			status: SUCCESS,
		},
		select: ({ state }) => submittedChange(state.data, state.variables),
	});
	readonly #cancels = useMutationState({
		filters: {
			mutationKey: ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY,
			status: PENDING,
		},
	});
	readonly #completes = useMutationState({
		filters: {
			mutationKey: ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY,
			status: PENDING,
		},
	});
	readonly #unindexedWithdrawals = $derived.by(() =>
		unindexed(this.#withdrawals, this.#account())
	);

	readonly deposits = $derived.by(() =>
		unindexed(this.#deposits, this.#account())
	);
	readonly withdrawals = $derived.by(() =>
		this.#unindexedWithdrawals.filter(
			(change) =>
				change.blockNumber !== null ||
				!this.#settledWithdrawals.has(hashKey(change.transactionHash))
		)
	);
	readonly cancelling = $derived(this.#cancels.length > 0);
	readonly completing = $derived(this.#completes.length > 0);

	constructor(
		account: () => IndexedAccount | undefined,
		observed: () => EscrowPendingChanges | undefined
	) {
		this.#account = account;
		this.#observed = observed;
		watch(
			() =>
				[
					this.#unindexedWithdrawals,
					this.#account(),
					this.#observed(),
				] as const,
			([changes, current, seen]) => {
				for (const change of changes) {
					if (
						change.blockNumber === null &&
						withdrawalObserved(change, current, seen)
					) {
						this.#settledWithdrawals.add(hashKey(change.transactionHash));
					}
				}
			}
		);
	}
}

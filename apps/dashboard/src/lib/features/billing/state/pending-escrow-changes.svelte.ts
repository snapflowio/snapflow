/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowAccount } from '@snapflow/api-client';
import {
	type Mutation,
	type MutationStatus,
	useMutationState,
} from '@tanstack/svelte-query';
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
import type {
	LocalEscrowActivity,
	LocalEscrowChange,
} from '#lib/features/billing/lib/pending-escrow.ts';

type EscrowWrite<Data, Variables> = Mutation<Data, Error, Variables, unknown>;

type IndexedAccount = Pick<EscrowAccount, 'indexedThroughBlock'>;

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

function total(changes: readonly LocalEscrowChange[]): bigint {
	return changes.reduce((sum, change) => sum + change.amount, 0n);
}

export class PendingEscrowChanges implements LocalEscrowActivity {
	readonly #account: () => IndexedAccount | undefined;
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

	readonly deposits = $derived.by(() =>
		unindexed(this.#deposits, this.#account())
	);
	readonly withdrawals = $derived.by(() =>
		unindexed(this.#withdrawals, this.#account())
	);
	readonly cancelling = $derived(this.#cancels.length > 0);
	readonly completing = $derived(this.#completes.length > 0);
	readonly depositMicroUsd = $derived(total(this.deposits));
	readonly withdrawalMicroUsd = $derived(total(this.withdrawals));

	constructor(account: () => IndexedAccount | undefined) {
		this.#account = account;
	}
}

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
	EscrowDepositStatus,
	type PublicSettlementConfig,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { escrowDepositStatusQueryOptions } from '#lib/api/settlement/escrow.ts';
import { escrowDepositMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import {
	amountError,
	belowMinimumMessage,
	runwayAfterSeconds,
} from '#lib/features/billing/lib/escrow/escrow-amount.ts';
import type { DepositLimit } from '#lib/features/billing/lib/funding/deposit-limit.ts';
import {
	FundingPayer,
	type FundingSource,
} from '#lib/features/billing/state/funding-source.svelte.ts';
import { usdcBalanceQueryOptions } from '#lib/integrations/wallet/usdc-balance.ts';

const ABOVE_BALANCE_MESSAGES = {
	[FundingPayer.Safe]: 'This is more USDC than the team wallet holds.',
	[FundingPayer.Connected]:
		'This is more USDC than the connected wallet holds.',
} as const satisfies Record<FundingPayer, string>;

export const DepositProgress = {
	Signing: 'signing',
	Sent: 'sent',
	Confirming: 'confirming',
	Finalizing: 'finalizing',
	Added: 'added',
} as const;

export type DepositProgress =
	(typeof DepositProgress)[keyof typeof DepositProgress];

const STATUS_PROGRESS = {
	[EscrowDepositStatus.Confirming]: DepositProgress.Confirming,
	[EscrowDepositStatus.Finalizing]: DepositProgress.Finalizing,
	[EscrowDepositStatus.Credited]: DepositProgress.Added,
	[EscrowDepositStatus.NotFound]: null,
} as const satisfies Record<EscrowDepositStatus, DepositProgress | null>;

export interface EscrowDepositInputs {
	settlement: PublicSettlementConfig;
	source: () => FundingSource;
	account: () => EscrowAccount | undefined;
	minimum: () => bigint | null;
	limit: () => DepositLimit | null;
	suggested: () => bigint | null;
}

export class EscrowDeposit {
	readonly #inputs: EscrowDepositInputs;
	readonly #source = $derived.by(() => this.#inputs.source());
	readonly #account = $derived.by(() => this.#inputs.account());
	#entered = $state<bigint | null | undefined>(undefined);
	payer = $state<FundingPayer>(FundingPayer.Connected);
	readonly prefill = $derived.by(() => {
		const suggested = this.#inputs.suggested();
		const balance = this.payerBalance.data;
		if (suggested === null || !balance) return null;
		if (balance < suggested) return balance;
		return suggested;
	});
	readonly edited = $derived(
		this.#entered !== undefined && this.#entered !== this.prefill
	);

	get amount(): bigint | null {
		return this.#entered === undefined ? this.prefill : this.#entered;
	}

	set amount(value: bigint | null) {
		this.#entered = value;
	}

	readonly mutation = createMutation(() => escrowDepositMutationOptions());
	readonly payerReason = $derived(this.#source.payerReason(this.payer));
	readonly payerBalance;
	readonly submission = $derived(this.mutation.data ?? null);
	readonly #transactionHash = $derived(
		this.submission?.transactionHash ?? null
	);
	readonly status = createQuery(() => ({
		...escrowDepositStatusQueryOptions(this.#transactionHash ?? ''),
		enabled: this.#transactionHash !== null,
	}));
	readonly pending = $derived(this.mutation.isPending);
	readonly limit = $derived.by(() => this.#inputs.limit());
	readonly roomLeft = $derived(
		this.limit?.notice && !this.limit.reached ? this.limit.room : null
	);
	readonly error = $derived.by(() => {
		const minimum = this.#inputs.minimum();
		if (this.amount !== null && minimum !== null && this.amount < minimum) {
			return belowMinimumMessage(minimum);
		}
		const limit = this.limit;
		if (this.amount !== null && limit !== null && this.amount > limit.room) {
			return limit.aboveRoomMessage;
		}
		return amountError(
			this.amount,
			this.payerBalance.data,
			ABOVE_BALANCE_MESSAGES[this.payer]
		);
	});
	readonly ready = $derived(
		this.payerReason === null &&
			this.amount !== null &&
			this.error === null &&
			!this.pending
	);
	readonly availableAfter = $derived(
		BigInt(this.#account?.availableMicroUsd ?? '0') + (this.amount ?? 0n)
	);
	readonly runwayAfterSeconds = $derived(
		this.#account
			? runwayAfterSeconds(this.availableAfter, this.#account)
			: null
	);
	readonly progress: DepositProgress | null = $derived.by(() => {
		if (this.pending) return DepositProgress.Signing;
		const submission = this.submission;
		if (!submission) return null;
		const status = this.status.data?.status;
		const reached = status ? STATUS_PROGRESS[status] : null;
		if (reached) return reached;
		return submission.receipt
			? DepositProgress.Confirming
			: DepositProgress.Sent;
	});

	constructor(inputs: EscrowDepositInputs) {
		this.#inputs = inputs;
		this.payerBalance = createQuery(() =>
			usdcBalanceQueryOptions(
				this.#inputs.settlement,
				this.#source.payerAddress(this.payer)
			)
		);
	}

	reset = (): void => {
		if (this.pending) return;
		this.#entered = undefined;
		this.mutation.reset();
	};

	submit = (onSubmitted: (transactionHash: string) => void): void => {
		const customer = this.#source.customer;
		if (!(this.ready && this.amount !== null && customer)) return;
		this.mutation.mutate(
			{
				funder: this.#source.payerFunder(this.payer),
				customer,
				amount: this.amount,
			},
			{
				onSuccess: ({ transactionHash }) => {
					if (transactionHash) onSubmitted(transactionHash);
				},
			}
		);
	};
}

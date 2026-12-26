/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EscrowAccount, PendingDepositKind } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { getPublicConfig } from '#lib/api/public-config.ts';
import {
	escrowPendingChangesQueryOptions,
	escrowPendingUnavailable,
} from '#lib/api/settlement/escrow-pending.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	escrowIndexingDelayed,
	type PendingEscrowRow,
	pendingEscrowRows,
	sameHash,
} from '#lib/features/billing/lib/escrow/pending-escrow.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import { PendingEscrowChanges } from './pending-escrow-changes.svelte.ts';

function creditedDeposits(
	previous: readonly PendingEscrowRow[],
	next: readonly PendingEscrowRow[]
): PendingEscrowRow[] {
	const remaining = new Set(next.map((row) => row.id));
	return previous.filter(
		(row) =>
			row.kind === 'deposit' &&
			row.source === PendingDepositKind.Escrow &&
			!remaining.has(row.id) &&
			!next.some(
				(nextRow) =>
					nextRow.transactionHash !== null &&
					sameHash(nextRow.transactionHash, row.transactionHash)
			)
	);
}

export class EscrowPendingRows {
	readonly #account: () => EscrowAccount | undefined;
	readonly #local: PendingEscrowChanges;
	readonly #hostedCredits = new Set<string>();
	readonly #blockTime = settlementChain(
		getPublicConfig().settlement.chainId
	).blockTime;
	readonly query = createQuery(() => escrowPendingChangesQueryOptions());

	readonly unavailable = $derived(
		this.query.isError && escrowPendingUnavailable(this.query.error)
	);
	readonly #changes = $derived(this.query.data);
	readonly rows: PendingEscrowRow[] = $derived.by(() => {
		const account = this.#account();
		return account
			? pendingEscrowRows(account, this.#changes, this.#local, this.#blockTime)
			: [];
	});
	readonly delayed = $derived(escrowIndexingDelayed(this.#changes));
	readonly autoTopUpChanges = $derived(this.#changes?.autoTopUpChanges ?? []);

	constructor(account: () => EscrowAccount | undefined) {
		this.#account = account;
		this.#local = new PendingEscrowChanges(account, () => this.#changes);
		watch(
			() => this.rows,
			(next, previous) => {
				if (!(previous && this.query.data)) return;
				for (const row of creditedDeposits(previous, next)) {
					if (this.#hosted(row.transactionHash)) continue;
					toast.success(`${formatUsd(row.amountMicroUsd.toString())} added`);
				}
			}
		);
	}

	hostCredit = (transactionHash: string): (() => void) => {
		this.#hostedCredits.add(transactionHash);
		return () => {
			this.#hostedCredits.delete(transactionHash);
		};
	};

	#hosted(transactionHash: string | null): boolean {
		if (transactionHash === null) return false;
		for (const hosted of this.#hostedCredits) {
			if (sameHash(hosted, transactionHash)) return true;
		}
		return false;
	}
}

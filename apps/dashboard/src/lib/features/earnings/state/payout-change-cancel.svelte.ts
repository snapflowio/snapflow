/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostMachineEarnings } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { type Address, getAddress } from 'viem';
import {
	cancelPayoutChangesMutationOptions,
	type EscrowFunderSource,
} from '#lib/api/settlement/escrow-writes.ts';
import {
	type PayoutChange,
	payoutChangePending,
} from '#lib/features/earnings/lib/payout-state.ts';
import {
	sameAddress,
	shortAddress,
} from '#lib/features/wallet/lib/payment-wallet.ts';
import { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { UserWalletState } from '#lib/features/wallet/state/user-wallet.svelte.ts';
import { Clock } from '#lib/utils/clock.svelte.ts';

const CLOCK_TICK_MILLISECONDS = 60_000;

export class PayoutChangeCancel {
	readonly #machines: () => readonly HostMachineEarnings[];
	readonly #clock = new Clock(CLOCK_TICK_MILLISECONDS);
	readonly own = new UserWalletState();
	readonly connected = new ConnectedWallet();
	readonly #cancel = createMutation(() => cancelPayoutChangesMutationOptions());

	readonly now = $derived(this.#clock.now);
	readonly cancelling = $derived(this.#cancel.isPending);
	readonly pending: readonly HostMachineEarnings[] = $derived.by(() =>
		this.#machines().filter((machine) => payoutChangePending(machine, this.now))
	);
	readonly cancellable: readonly HostMachineEarnings[] = $derived(
		this.pending.filter((machine) => this.canCancel(machine))
	);

	constructor(machines: () => readonly HostMachineEarnings[]) {
		this.#machines = machines;
	}

	funderFor = (payout: string | null): EscrowFunderSource | null => {
		if (this.own.signing && sameAddress(this.own.address, payout)) {
			return this.own.escrowFunder;
		}
		return this.connected.ready && this.connected.controls(payout)
			? this.connected.escrowFunder
			: null;
	};

	canCancel = (change: PayoutChange): boolean =>
		payoutChangePending(change, this.now) &&
		this.funderFor(change.payoutAddress) !== null;

	cancelReason = (change: PayoutChange): string | undefined => {
		if (this.canCancel(change) || !change.payoutAddress) return undefined;
		return `Only the current payout wallet ${shortAddress(change.payoutAddress)} can cancel. Connect it, or use your Snapflow wallet if it is that one.`;
	};

	cancel = async (changes: readonly PayoutChange[]): Promise<void> => {
		const groups = new Map<string, Address[]>();
		for (const change of changes) {
			if (!(change.payoutAddress && this.canCancel(change))) continue;
			const payout = getAddress(change.payoutAddress);
			groups.set(payout, [
				...(groups.get(payout) ?? []),
				getAddress(change.hostAddress),
			]);
		}
		for (const [payout, hosts] of groups) {
			const funder = this.funderFor(payout);
			if (!funder) continue;
			try {
				await this.#cancel.mutateAsync({ funder, hosts });
			} catch {
				return;
			}
		}
	};
}

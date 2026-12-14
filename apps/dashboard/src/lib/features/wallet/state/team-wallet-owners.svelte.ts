/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type TeamWalletOwner,
	TeamWalletOwnerStatus,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { membersQueryOptions } from '#lib/api/organizations/members.ts';
import { changeTeamWalletOwnerMutationOptions } from '#lib/api/settlement/team-wallet.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';

const FORMER_MEMBER = 'Former member';
const NOT_SIGNING_REASON =
	'Your passkey must be an active key on the team wallet';
const OWN_KEY_REASON = 'Another admin removes your own key';
const LAST_KEY_REASON = 'The team wallet needs at least one member key';
const BUSY_REASON = 'Another key change is in progress';

export interface TeamWalletOwnerRow {
	owner: TeamWalletOwner;
	name: string;
	detail: string;
}

export class TeamWalletOwners {
	readonly #auth = getAuth();
	readonly #walletOf: () => TeamWalletState;
	readonly #wallet = $derived.by(() => this.#walletOf());
	readonly #members = createQuery(() =>
		membersQueryOptions(this.#auth.activeOrganizationId ?? '')
	);
	readonly change = createMutation(() =>
		changeTeamWalletOwnerMutationOptions()
	);

	readonly #names = $derived(
		new Map(
			(this.#members.data ?? []).map((member) => [
				member.userId,
				member.user.name || member.user.email,
			])
		)
	);
	readonly #activeCount = $derived(
		(this.#wallet.wallet?.owners ?? []).filter(
			(owner) => owner.status === TeamWalletOwnerStatus.Active
		).length
	);
	readonly rows: readonly TeamWalletOwnerRow[] = $derived(
		(this.#wallet.wallet?.owners ?? [])
			.filter((owner) => owner.status !== TeamWalletOwnerStatus.Removed)
			.map((owner) => ({
				owner,
				name:
					(owner.userId ? this.#names.get(owner.userId) : undefined) ??
					FORMER_MEMBER,
				detail: owner.mine
					? `You · ${shortAddress(owner.signerAddress)}`
					: shortAddress(owner.signerAddress),
			}))
	);
	readonly pendingRequests = $derived(
		this.rows.filter(
			(row) => row.owner.status === TeamWalletOwnerStatus.PendingAdd
		).length
	);

	constructor(wallet: () => TeamWalletState) {
		this.#walletOf = wallet;
	}

	#busyReason(): string | undefined {
		if (this.change.isPending) return BUSY_REASON;
		return this.#wallet.signing ? undefined : NOT_SIGNING_REASON;
	}

	approveReason = (): string | undefined => this.#busyReason();

	removeReason = (owner: TeamWalletOwner): string | undefined => {
		if (owner.mine) return OWN_KEY_REASON;
		if (
			owner.status === TeamWalletOwnerStatus.Active &&
			this.#activeCount <= 1
		) {
			return LAST_KEY_REASON;
		}
		return this.#busyReason();
	};

	apply = (owner: TeamWalletOwner): void => {
		const wallet = this.#wallet;
		const signing = wallet.signing;
		if (!signing || this.change.isPending) return;
		this.change.mutate({
			owner,
			signing,
			confirmFee: wallet.feeConfirmation.request,
		});
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { createQuery } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import { isAddress, isAddressEqual } from 'viem';
import { accountDeletionBlockersQueryOptions } from '#lib/api/deletion-blockers.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import type { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';

const NO_RECIPIENT = '';

export class DeletionDestination {
	readonly #auth = getAuth();
	readonly #send: UsdcSend;
	readonly #personal = $derived(
		this.#auth.activeOrganization?.personal === true
	);
	readonly #blockers = createQuery(() => ({
		...accountDeletionBlockersQueryOptions(),
		enabled: this.#personal,
	}));
	readonly address = $derived.by(() => {
		const address = this.#personal
			? this.#blockers.data?.scheduledDeletion?.destinationAddress
			: undefined;
		return address && isAddress(address) ? address : null;
	});
	readonly differs = $derived.by(() => {
		const recipient = this.#send.checksummedRecipient;
		return (
			this.address !== null &&
			recipient !== null &&
			!isAddressEqual(this.address, recipient)
		);
	});
	readonly edited = $derived.by(
		() => this.#send.recipient !== (this.address ?? NO_RECIPIENT)
	);

	constructor(send: UsdcSend) {
		this.#send = send;
		$effect(() => {
			const address = this.address;
			if (address && untrack(() => send.recipient) === NO_RECIPIENT) {
				send.recipient = address;
			}
		});
	}
}

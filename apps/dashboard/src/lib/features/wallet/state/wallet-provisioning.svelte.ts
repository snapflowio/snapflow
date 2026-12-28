/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiErrorCode } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { passkeysQueryOptions } from '#lib/api/account/passkeys.ts';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import {
	ensureTeamWalletMutationOptions,
	requestTeamWalletKeyMutationOptions,
	teamWalletQueryOptions,
} from '#lib/api/settlement/team-wallet-queries.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { myOwners } from '#lib/features/wallet/lib/wallet-signer.ts';

const CREATE_FAILURE = 'Failed to create the team wallet';
const REQUEST_FAILURE = 'Failed to request a key on the team wallet';

function reportUnlessNotWalletCapable(failure: string) {
	return (error: Error): void => {
		if (!hasErrorCode(error, ApiErrorCode.WalletPasskeyNotP256)) {
			showApiError(error, failure);
		}
	};
}

export class WalletProvisioning {
	readonly #auth = getAuth();
	readonly #permission = getOrganizationPermission();
	readonly #wallet = createQuery(() => teamWalletQueryOptions());
	readonly #passkeys = createQuery(() => passkeysQueryOptions());
	readonly #ensure = createMutation(() =>
		quietMutation(ensureTeamWalletMutationOptions())
	);
	readonly #requestKey = createMutation(() =>
		quietMutation(requestTeamWalletKeyMutationOptions())
	);
	readonly #canCreate = $derived(this.#permission.can({ billing: ['manage'] }));
	#attempted: string | null = null;

	constructor() {
		watch(
			() =>
				[
					this.#auth.activeOrganizationId,
					this.#wallet.data,
					this.#passkeys.data,
				] as const,
			([organizationId, wallet, passkeys]) => {
				if (
					this.#auth.session?.session.impersonatedBy ||
					!organizationId ||
					wallet === undefined ||
					!passkeys ||
					passkeys.length === 0 ||
					this.#ensure.isPending ||
					this.#requestKey.isPending
				) {
					return;
				}
				const attempt = `${organizationId}:${passkeys.length}`;
				if (this.#attempted === attempt) return;
				if (wallet === null) {
					if (!this.#canCreate) return;
					this.#attempted = attempt;
					this.#ensure.mutate(undefined, {
						onError: reportUnlessNotWalletCapable(CREATE_FAILURE),
					});
					return;
				}
				if (myOwners(wallet).length > 0) return;
				this.#attempted = attempt;
				this.#requestKey.mutate(undefined, {
					onError: reportUnlessNotWalletCapable(REQUEST_FAILURE),
				});
			}
		);
	}
}

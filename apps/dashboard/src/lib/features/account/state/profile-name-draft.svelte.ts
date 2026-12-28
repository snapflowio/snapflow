/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { userNameSchema } from '@snapflow/schemas/auth/constants/identity.constants';
import { watch } from 'runed';
import { updateProfileName } from '#lib/api/auth/account.ts';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';

const UPDATE_FAILED_MESSAGE = 'Failed to update profile';

export class ProfileNameDraft {
	readonly #auth = getAuth();
	name = $state('');
	saving = $state(false);
	#validated = $state(false);
	readonly #initial = $derived(this.#auth.user?.name ?? '');

	readonly dirty = $derived(this.name.trim() !== this.#initial);
	readonly #parsed = $derived(userNameSchema.safeParse(this.name));
	readonly error = $derived(
		this.#validated && !this.#parsed.success
			? (this.#parsed.error.issues[0]?.message ?? null)
			: null
	);

	constructor() {
		watch(
			() => this.#initial,
			(initial) => {
				this.name = initial;
				this.#validated = false;
			}
		);
	}

	discard = (): void => {
		this.name = this.#initial;
		this.#validated = false;
	};

	save = async (): Promise<void> => {
		if (this.saving || !this.dirty) return;
		this.#validated = true;
		if (!this.#parsed.success) return;
		this.saving = true;
		try {
			await updateProfileName(this.#parsed.data);
			await this.#auth.refetch();
		} catch (error) {
			showApiError(error, UPDATE_FAILED_MESSAGE);
		} finally {
			this.saving = false;
		}
	};
}

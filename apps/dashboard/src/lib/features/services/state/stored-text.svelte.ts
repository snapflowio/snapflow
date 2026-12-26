/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RefetchOptions } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { isTextConflict } from '#lib/api/errors/text-conflict.ts';

export interface StoredTextQuery {
	refetch: (options?: RefetchOptions) => Promise<unknown>;
}

interface StoredTextOptions {
	query: StoredTextQuery;
	stored: () => string;
	draft: () => string;
	reset: () => void;
}

export class StoredText {
	conflict = $state(false);
	loading = $state(false);

	readonly #options: StoredTextOptions;
	#opened = '';

	constructor(options: StoredTextOptions) {
		this.#options = options;
		watch([options.stored, options.draft], ([stored, draft]) => {
			if (draft !== stored && draft !== this.#opened) return;
			this.#opened = stored;
			this.conflict = false;
			if (draft !== stored) options.reset();
		});
	}

	save = async (
		value: string,
		submit: (value: string, expected: string) => Promise<unknown>
	): Promise<boolean> => {
		const opened = this.#opened;
		this.conflict = false;
		try {
			await submit(value, opened);
		} catch (error) {
			this.conflict = isTextConflict(error);
			return false;
		}
		if (this.#opened === opened) this.#opened = value;
		return true;
	};

	load = async (): Promise<void> => {
		this.loading = true;
		try {
			await this.#options.query.refetch({ throwOnError: true });
			this.#options.reset();
			this.#opened = this.#options.draft();
			this.conflict = false;
		} catch (error) {
			showApiError(error, 'Failed to load the stored text');
		} finally {
			this.loading = false;
		}
	};
}

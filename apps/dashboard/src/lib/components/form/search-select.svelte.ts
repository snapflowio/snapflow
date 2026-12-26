/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Debounced } from 'runed';
import { SEARCH_DEBOUNCE_MILLISECONDS } from '#lib/routing/search-params.svelte.ts';

export class SearchSelect {
	open = $state(false);
	search = $state('');
	readonly #term = new Debounced(
		() => this.search.trim(),
		SEARCH_DEBOUNCE_MILLISECONDS
	);

	get term(): string {
		return this.#term.current;
	}

	setOpen = (open: boolean): void => {
		this.open = open;
		if (open) this.search = '';
	};
}

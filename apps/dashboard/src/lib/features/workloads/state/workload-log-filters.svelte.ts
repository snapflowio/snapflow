/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LOG_SEARCH_MAX_LENGTH,
	LOG_SINCE_LONGEST_PRESET,
	LOG_TAIL,
} from '@snapflow/schemas/log/constants/log.constants';
import type { LogQuery } from '@snapflow/schemas/log/schemas/log-query.schema';
import { Debounced } from 'runed';
import { SEARCH_DEBOUNCE_MILLISECONDS } from '#lib/routing/search-params.svelte.ts';

export class WorkloadLogFilters {
	since = $state<string>(LOG_SINCE_LONGEST_PRESET);
	tail = $state<number>(LOG_TAIL.DEFAULT);
	search = $state('');
	timestamps = $state(true);
	following = $state(true);

	readonly #appliedSearch = new Debounced(
		() => this.search.trim(),
		SEARCH_DEBOUNCE_MILLISECONDS
	);
	readonly appliedSearch = $derived(this.#appliedSearch.current);
	readonly query: LogQuery = $derived.by(() => ({
		since: this.since,
		tail: this.tail,
		search: this.appliedSearch.slice(0, LOG_SEARCH_MAX_LENGTH) || undefined,
	}));
}

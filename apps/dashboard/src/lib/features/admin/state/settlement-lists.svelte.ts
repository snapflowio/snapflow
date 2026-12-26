/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	AdminCollectionRun,
	AdminEarningsPosting,
} from '@snapflow/api-client';
import { createInfiniteQuery, keepPreviousData } from '@tanstack/svelte-query';
import {
	adminCollectionRunsInfiniteQueryOptions,
	adminEarningsPostingsInfiniteQueryOptions,
} from '#lib/api/admin/settlement.ts';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	COLLECTION_RUN_FILTER_KEYS,
	COLLECTION_RUN_SORT_ACCESSORS,
	COLLECTION_RUN_SORT_OPTIONS,
	COLLECTION_RUN_STATUS_OPTIONS,
	collectionRunsSearchSchema,
	EARNINGS_POSTING_FILTER_KEYS,
	EARNINGS_POSTING_SORT_ACCESSORS,
	EARNINGS_POSTING_SORT_OPTIONS,
	EARNINGS_POSTING_STATUS_OPTIONS,
	earningsPostingsSearchSchema,
} from '#lib/features/admin/lib/lists/settlement-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export class CollectionRunsList {
	readonly #params = new SearchParams(collectionRunsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: COLLECTION_RUN_SORT_OPTIONS,
		filterKeys: COLLECTION_RUN_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: COLLECTION_RUN_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
		],
	});
	readonly runsQuery = createInfiniteQuery(() => ({
		...adminCollectionRunsInfiniteQueryOptions(this.#params.current.status),
		...cursorPages,
		placeholderData: keepPreviousData,
	}));

	readonly runs: readonly AdminCollectionRun[] = $derived.by(() =>
		sortRows(
			cursorPageItems(this.runsQuery.data).filter((run) =>
				matchesSearch(this.controls.search.value, [
					run.id,
					...run.transactionIds,
				])
			),
			this.controls.sort ?? null,
			COLLECTION_RUN_SORT_ACCESSORS
		)
	);

	loadOlder = (): void => {
		void this.runsQuery.fetchNextPage();
	};
}

export class EarningsPostingsList {
	readonly #params = new SearchParams(earningsPostingsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: EARNINGS_POSTING_SORT_OPTIONS,
		filterKeys: EARNINGS_POSTING_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: EARNINGS_POSTING_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
		],
	});
	readonly postingsQuery = createInfiniteQuery(() => ({
		...adminEarningsPostingsInfiniteQueryOptions(this.#params.current.status),
		...cursorPages,
		placeholderData: keepPreviousData,
	}));

	readonly postings: readonly AdminEarningsPosting[] = $derived.by(() =>
		sortRows(
			cursorPageItems(this.postingsQuery.data).filter((posting) =>
				matchesSearch(this.controls.search.value, [
					posting.id,
					posting.collectionRef,
					posting.collectionRunId ?? '',
					posting.transactionId ?? '',
				])
			),
			this.controls.sort ?? null,
			EARNINGS_POSTING_SORT_ACCESSORS
		)
	);

	loadOlder = (): void => {
		void this.postingsQuery.fetchNextPage();
	};
}

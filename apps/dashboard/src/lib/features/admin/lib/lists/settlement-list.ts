/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminCollectionRun,
	type AdminEarningsPosting,
	CollectionRunStatus,
	EarningsPostingStatus,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { titleCase } from '#lib/utils/text.ts';

export const COLLECTION_RUN_SORT_OPTIONS = [
	{ id: 'started', label: 'Started' },
	{ id: 'claimed', label: 'Claimed' },
] as const;

export const COLLECTION_RUN_SORT_ACCESSORS: ResourceListSortAccessors<
	AdminCollectionRun,
	SortColumn<typeof COLLECTION_RUN_SORT_OPTIONS>
> = {
	started: (run) => run.startedAt,
	claimed: (run) => BigInt(run.claimedMicroUsd),
};

export const COLLECTION_RUN_STATUS_OPTIONS = Object.values(
	CollectionRunStatus
).map((status) => ({ label: titleCase(status), value: status }));

export const COLLECTION_RUN_FILTER_KEYS = ['status'] as const;

export const collectionRunsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['started', 'claimed']),
	status: searchParamArray(z.enum(CollectionRunStatus)).catch([]),
});

export const EARNINGS_POSTING_SORT_OPTIONS = [
	{ id: 'created', label: 'Created' },
	{ id: 'total', label: 'Total' },
] as const;

export const EARNINGS_POSTING_SORT_ACCESSORS: ResourceListSortAccessors<
	AdminEarningsPosting,
	SortColumn<typeof EARNINGS_POSTING_SORT_OPTIONS>
> = {
	created: (posting) => posting.createdAt,
	total: (posting) => BigInt(posting.totalMicroUsd),
};

export const EARNINGS_POSTING_STATUS_OPTIONS = Object.values(
	EarningsPostingStatus
).map((status) => ({ label: titleCase(status), value: status }));

export const EARNINGS_POSTING_FILTER_KEYS = ['status'] as const;

export const earningsPostingsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['created', 'total']),
	status: searchParamArray(z.enum(EarningsPostingStatus)).catch([]),
});

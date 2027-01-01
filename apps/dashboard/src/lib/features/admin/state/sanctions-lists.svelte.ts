/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionsListStatus } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminSanctionsListsQueryOptions,
	approveSanctionsListMutationOptions,
} from '#lib/api/admin/sanctions-cases.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	approveListCopy,
	SANCTIONS_LIST_FILTER_KEYS,
	SANCTIONS_LIST_SORT_ACCESSORS,
	SANCTIONS_LIST_SORT_OPTIONS,
	sanctionsListsSearchSchema,
} from '#lib/features/admin/lib/lists/sanctions-lists-list.ts';
import { SANCTIONS_LIST_LABEL } from '#lib/features/admin/lib/sanctions-labels.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';

export class SanctionsLists {
	readonly #params = new SearchParams(sanctionsListsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: SANCTIONS_LIST_SORT_OPTIONS,
		filterKeys: SANCTIONS_LIST_FILTER_KEYS,
	});
	readonly listsQuery = createQuery(() => adminSanctionsListsQueryOptions());
	readonly #approve = createMutation(() =>
		approveSanctionsListMutationOptions()
	);

	readonly lists: readonly SanctionsListStatus[] = $derived.by(() =>
		sortRows(
			(this.listsQuery.data ?? []).filter((status) =>
				matchesSearch(this.controls.search.value, [
					SANCTIONS_LIST_LABEL[status.source],
					status.version ?? '',
					status.heldVersion ?? '',
				])
			),
			this.controls.sort ?? null,
			SANCTIONS_LIST_SORT_ACCESSORS
		)
	);

	listActions = (status: SanctionsListStatus): ResourceRowAction[] => [
		{
			icon: CircleCheck,
			label: 'Approve held update',
			onSelect: () => this.approve(status),
			visible: status.heldVersion !== null,
		},
	];

	approve = (status: SanctionsListStatus): void => {
		void confirm({
			...approveListCopy(status),
			tone: ConfirmTone.Danger,
			action: () => this.#approve.mutateAsync(status.source),
		});
	};
}

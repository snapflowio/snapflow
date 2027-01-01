/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ExposureCutover } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminCutoversQueryOptions,
	type CutoverActionRequest,
	cutoverActionMutationOptions,
} from '#lib/api/admin/cutovers.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	CUTOVER_ACTION_COPY,
	CUTOVER_ACTION_ICONS,
	CUTOVER_ACTION_ORDER,
	CUTOVER_FILTER_KEYS,
	CUTOVER_SORT_OPTIONS,
	CUTOVER_STATE_OPTIONS,
	cutoverConfirmCopy,
	cutoversSearchSchema,
} from '#lib/features/admin/lib/lists/cutovers-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Copy from '~icons/keyline-icons/copy-two-tone';

const ROLLBACK_ACTION = 'rollback';

export class CutoversList {
	readonly #params = new SearchParams(cutoversSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: CUTOVER_SORT_OPTIONS,
		filterKeys: CUTOVER_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'state',
				label: 'Status',
				options: CUTOVER_STATE_OPTIONS,
				values: this.#params.current.state,
				onChange: (state) => void this.#params.update({ state }),
			}),
		],
	});
	readonly cutoversQuery = createQuery(() => adminCutoversQueryOptions());
	readonly #runAction = createMutation(() => cutoverActionMutationOptions());

	readonly #allCutovers: readonly ExposureCutover[] = $derived.by(
		() => this.cutoversQuery.data ?? []
	);
	readonly #cutoversById = $derived.by(
		() =>
			new Map(this.#allCutovers.map((cutover) => [cutover.backendId, cutover]))
	);
	readonly cutovers: readonly ExposureCutover[] = $derived.by(() =>
		this.#allCutovers.filter(
			(cutover) =>
				matchesSearch(this.controls.search.value, [
					cutover.exposureId,
					cutover.backendId,
					cutover.edgeId,
					cutover.predecessorEdgeId,
				]) && matchesFilter(this.#params.current.state, cutover.state)
		)
	);

	cutoverActions = (cutover: ExposureCutover): ResourceRowAction[] => [
		...CUTOVER_ACTION_ORDER.map((action) => ({
			icon: CUTOVER_ACTION_ICONS[action],
			label: CUTOVER_ACTION_COPY[action].label,
			onSelect: () => this.#confirmAction({ action, cutover }),
		})),
		{
			icon: Copy,
			label: 'Copy exposure ID',
			onSelect: () => copyId(cutover.exposureId),
		},
	];

	cutoverRowActions = (backendId: string): ResourceRowAction[] => {
		const cutover = this.#cutoversById.get(backendId);
		return cutover ? this.cutoverActions(cutover) : [];
	};

	#confirmAction(request: CutoverActionRequest): void {
		void confirm({
			...cutoverConfirmCopy(request),
			tone:
				request.action === ROLLBACK_ACTION
					? ConfirmTone.Danger
					: ConfirmTone.Default,
			action: () => this.#runAction.mutateAsync(request),
		});
	}
}

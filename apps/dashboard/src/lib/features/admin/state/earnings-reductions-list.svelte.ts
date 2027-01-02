/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AdminEarningsReduction } from '@snapflow/api-client';
import {
	createInfiniteQuery,
	createMutation,
	keepPreviousData,
} from '@tanstack/svelte-query';
import {
	adminEarningsReductionsInfiniteQueryOptions,
	reduceHostEarningsMutationOptions,
} from '#lib/api/admin/earnings-reductions.ts';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ReduceEarningsModal from '#lib/features/admin/components/settlement/reduce-earnings-modal.svelte';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	earningsReductionsSearchSchema,
	REDUCTION_FILTER_KEYS,
	REDUCTION_REASON_OPTIONS,
	REDUCTION_SORT_ACCESSORS,
	REDUCTION_SORT_OPTIONS,
	REDUCTION_STATUS_OPTIONS,
	sanctionsCaseHref,
} from '#lib/features/admin/lib/lists/earnings-reductions-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { goto } from '$app/navigation';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Scale from '~icons/keyline-icons/scale-two-tone';

export class EarningsReductionsList {
	readonly #params = new SearchParams(earningsReductionsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: REDUCTION_SORT_OPTIONS,
		filterKeys: REDUCTION_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: REDUCTION_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
			adminFilter({
				id: 'reason',
				label: 'Reason',
				options: REDUCTION_REASON_OPTIONS,
				values: this.#params.current.reason,
				onChange: (reason) => void this.#params.update({ reason }),
			}),
		],
	});
	readonly reductionsQuery = createInfiniteQuery(() => ({
		...adminEarningsReductionsInfiniteQueryOptions({
			query: this.#params.current.q.trim(),
			statuses: this.#params.current.status,
			reasons: this.#params.current.reason,
		}),
		...cursorPages,
		placeholderData: keepPreviousData,
	}));
	readonly #reduction = new IdempotentSubmission();
	readonly #reduce = createMutation(() =>
		reduceHostEarningsMutationOptions(this.#reduction)
	);

	readonly reductions: readonly AdminEarningsReduction[] = $derived.by(() =>
		sortRows(
			cursorPageItems(this.reductionsQuery.data),
			this.controls.sort ?? null,
			REDUCTION_SORT_ACCESSORS
		)
	);
	readonly #reductionsById = $derived.by(
		() => new Map(this.reductions.map((reduction) => [reduction.id, reduction]))
	);

	readonly panel = new OpenRowParam(
		() => this.reductions,
		(reduction) => reduction.id
	);

	readonly create: ResourceCreateAction = {
		label: 'Reduce earnings',
		onSelect: () => this.#openCreate(),
	};

	reductionActions = (
		reduction: AdminEarningsReduction
	): ResourceRowAction[] => {
		const { sanctionsCaseId } = reduction;
		return [
			{
				icon: Scale,
				label: 'Open sanctions case',
				onSelect: () => {
					if (sanctionsCaseId) void goto(sanctionsCaseHref(sanctionsCaseId));
				},
				visible: sanctionsCaseId !== null,
			},
			{
				icon: Copy,
				label: 'Copy organization ID',
				onSelect: () => copyId(reduction.hostOrganizationId),
			},
		];
	};

	loadOlder = (): void => {
		void this.reductionsQuery.fetchNextPage();
	};

	reductionRowActions = (reductionId: string): ResourceRowAction[] => {
		const reduction = this.#reductionsById.get(reductionId);
		return reduction ? this.reductionActions(reduction) : [];
	};

	#openCreate(): void {
		void modals.open(ReduceEarningsModal, {
			onReduce: async (body) => {
				const { reductionId, offsetId } = await this.#reduce.mutateAsync(body);
				const created = reductionId ?? offsetId;
				if (created) this.panel.open(created);
			},
		});
	}
}

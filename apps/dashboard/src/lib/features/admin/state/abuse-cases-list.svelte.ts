/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AbuseCaseListItem,
	BannedHardwareSource,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllAbuseCasesQueryOptions,
	resolveAbuseCaseMutationOptions,
} from '#lib/api/admin/abuse-cases.ts';
import { banHardwareMutationOptions } from '#lib/api/admin/host-trust.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { openBanHardwareModal } from '#lib/features/admin/lib/ban-hardware.ts';
import {
	ABUSE_CASE_APPEAL_OPTIONS,
	ABUSE_CASE_FILTER_KEYS,
	ABUSE_CASE_OWNER_LABEL,
	ABUSE_CASE_SORT_ACCESSORS,
	ABUSE_CASE_SORT_OPTIONS,
	ABUSE_CASE_STATUS_OPTIONS,
	abuseCaseAppealState,
	abuseCasesSearchSchema,
	findingsSummary,
	isOpenCase,
	resolveAbuseCaseCopy,
} from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import ShieldX from '~icons/keyline-icons/shield-x-two-tone';

export class AbuseCasesList {
	readonly #params = new SearchParams(abuseCasesSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: ABUSE_CASE_SORT_OPTIONS,
		filterKeys: ABUSE_CASE_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: ABUSE_CASE_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
			adminFilter({
				id: 'appeal',
				label: 'Appeal',
				options: ABUSE_CASE_APPEAL_OPTIONS,
				values: this.#params.current.appeal,
				onChange: (appeal) => void this.#params.update({ appeal }),
			}),
		],
	});
	readonly casesQuery = createQuery(() => adminAllAbuseCasesQueryOptions());
	readonly #resolve = createMutation(() => resolveAbuseCaseMutationOptions());
	readonly #banHardware = createMutation(() => banHardwareMutationOptions());

	readonly #allCases: readonly AbuseCaseListItem[] = $derived.by(
		() => this.casesQuery.data ?? []
	);
	readonly #casesById = $derived.by(
		() => new Map(this.#allCases.map((abuseCase) => [abuseCase.id, abuseCase]))
	);
	readonly cases: readonly AbuseCaseListItem[] = $derived.by(() =>
		sortRows(
			this.#allCases.filter(
				(abuseCase) =>
					matchesSearch(this.controls.search.value, [
						abuseCase.id,
						abuseCase.ownerId,
						abuseCase.sandboxId,
						abuseCase.organizationId,
						abuseCase.machineId ?? '',
						findingsSummary(abuseCase),
					]) &&
					matchesFilter(this.#params.current.status, abuseCase.status) &&
					matchesFilter(
						this.#params.current.appeal,
						abuseCaseAppealState(abuseCase)
					)
			),
			this.controls.sort ?? null,
			ABUSE_CASE_SORT_ACCESSORS
		)
	);

	readonly panel = new OpenRowParam(
		() => this.cases,
		(abuseCase) => abuseCase.id
	);

	caseActions = (abuseCase: AbuseCaseListItem): ResourceRowAction[] => [
		{
			icon: CircleCheck,
			label: 'Resolve',
			onSelect: () => this.resolve(abuseCase),
			visible: isOpenCase(abuseCase),
		},
		{
			icon: ShieldX,
			label: 'Ban hardware',
			onSelect: () => this.banHardware(abuseCase),
			visible: abuseCase.machineId !== null,
		},
		{
			icon: Copy,
			label: `Copy ${ABUSE_CASE_OWNER_LABEL[abuseCase.ownerKind].toLowerCase()} ID`,
			onSelect: () => copyId(abuseCase.ownerId),
		},
		{
			icon: Copy,
			label: 'Copy organization ID',
			onSelect: () => copyId(abuseCase.organizationId),
		},
	];

	caseRowActions = (caseId: string): ResourceRowAction[] => {
		const abuseCase = this.#casesById.get(caseId);
		return abuseCase ? this.caseActions(abuseCase) : [];
	};

	banHardware = (abuseCase: AbuseCaseListItem): void => {
		if (abuseCase.machineId === null) return;
		openBanHardwareModal(abuseCase.machineId, (reason) =>
			this.#banHardware.mutateAsync({
				source: BannedHardwareSource.AbuseCase,
				sourceId: abuseCase.id,
				reason,
			})
		);
	};

	resolve = (abuseCase: AbuseCaseListItem): void => {
		void confirm({
			...resolveAbuseCaseCopy(abuseCase),
			tone: ConfirmTone.Danger,
			action: () => this.#resolve.mutateAsync(abuseCase),
		});
	};
}

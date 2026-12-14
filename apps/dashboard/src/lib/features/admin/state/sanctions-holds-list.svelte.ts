/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Copy from '@lucide/svelte/icons/copy';
import LockKeyholeOpen from '@lucide/svelte/icons/lock-keyhole-open';
import type { SanctionsHold } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminSanctionsHoldsQueryOptions,
	releaseSanctionsHoldMutationOptions,
} from '#lib/api/admin/sanctions-holds.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyId } from '#lib/features/admin/lib/admin-list.ts';
import {
	SANCTIONS_HOLD_FILTER_KEYS,
	SANCTIONS_HOLD_SORT_OPTIONS,
	sanctionsHoldsSearchSchema,
} from '#lib/features/admin/lib/sanctions-holds-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export class SanctionsHoldsList {
	readonly #params = new SearchParams(sanctionsHoldsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: SANCTIONS_HOLD_SORT_OPTIONS,
		filterKeys: SANCTIONS_HOLD_FILTER_KEYS,
	});
	readonly holdsQuery = createQuery(() => adminSanctionsHoldsQueryOptions());
	readonly release = createMutation(() =>
		releaseSanctionsHoldMutationOptions()
	);

	releasing = $state.raw<SanctionsHold | null>(null);

	readonly #allHolds: readonly SanctionsHold[] = $derived.by(
		() => this.holdsQuery.data ?? []
	);
	readonly #holdsById = $derived.by(
		() => new Map(this.#allHolds.map((hold) => [hold.id, hold]))
	);
	readonly holds: readonly SanctionsHold[] = $derived.by(() =>
		this.#allHolds.filter((hold) =>
			matchesSearch(this.controls.search.value, [
				hold.id,
				hold.organizationId,
				hold.organizationName,
				hold.customerAddress,
				hold.payerAddress,
				hold.transactionHash,
			])
		)
	);

	holdActions = (hold: SanctionsHold): ResourceRowAction[] => [
		{
			icon: LockKeyholeOpen,
			label: 'Release hold',
			onSelect: () => {
				this.releasing = hold;
			},
		},
		{
			icon: Copy,
			label: 'Copy payer address',
			onSelect: () => copyId(hold.payerAddress),
		},
		{
			icon: Copy,
			label: 'Copy transaction hash',
			onSelect: () => copyId(hold.transactionHash),
		},
	];

	holdRowActions = (holdId: string): ResourceRowAction[] => {
		const hold = this.#holdsById.get(holdId);
		return hold ? this.holdActions(hold) : [];
	};

	setReleaseOpen = (open: boolean): void => {
		if (!open) this.releasing = null;
	};

	confirmRelease = (): void => {
		if (this.releasing) {
			this.release.mutate(
				{ path: { holdId: this.releasing.id } },
				{ onSuccess: () => this.setReleaseOpen(false) }
			);
		}
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Edge } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllEdgesQueryOptions,
	deleteEdgeMutationOptions,
	setEdgeStatusMutationOptions,
} from '#lib/api/admin/edges.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import CreateEdgeModal from '#lib/features/admin/components/edges/create-edge-modal.svelte';
import ReissueEdgeSecretModal from '#lib/features/admin/components/edges/reissue-edge-secret-modal.svelte';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	deleteEdgeCopy,
	EDGE_CONFIRM_STATUS,
	EDGE_FILTER_KEYS,
	EDGE_SORT_OPTIONS,
	EDGE_STATUS_ACTIONS,
	EDGE_STATUS_ICONS,
	EDGE_STATUS_OPTIONS,
	type EdgeConfirmAction,
	edgeConfirmCopy,
	edgesSearchSchema,
} from '#lib/features/admin/lib/lists/edges-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';

export class EdgesList {
	readonly #params = new SearchParams(edgesSearchSchema);
	readonly #setStatus = createMutation(() => setEdgeStatusMutationOptions());

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: EDGE_SORT_OPTIONS,
		filterKeys: EDGE_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: EDGE_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
		],
	});
	readonly edgesQuery = createQuery(() => adminAllEdgesQueryOptions());
	readonly #delete = createMutation(() => deleteEdgeMutationOptions());

	readonly #allEdges: readonly Edge[] = $derived.by(
		() => this.edgesQuery.data ?? []
	);
	readonly #edgesById = $derived.by(
		() => new Map(this.#allEdges.map((edge) => [edge.id, edge]))
	);
	readonly edges: readonly Edge[] = $derived.by(() =>
		this.#allEdges.filter(
			(edge) =>
				matchesSearch(this.controls.search.value, [
					edge.id,
					edge.name,
					edge.publicHost,
				]) && matchesFilter(this.#params.current.status, edge.status)
		)
	);

	edgeActions = (edge: Edge): ResourceRowAction[] => [
		...EDGE_STATUS_ACTIONS.map(({ label, status, confirm }) => ({
			icon: EDGE_STATUS_ICONS[status],
			label,
			onSelect: () => {
				if (confirm) this.#confirmStatus(edge, confirm);
				else this.#setStatus.mutate({ edge, status });
			},
			disabled: this.#setStatus.isPending,
			visible: status !== edge.status,
		})),
		{
			icon: KeyRound,
			label: 'Reissue enrollment secret',
			onSelect: () => void modals.open(ReissueEdgeSecretModal, { edge }),
		},
		{ icon: Copy, label: 'Copy ID', onSelect: () => copyId(edge.id) },
		{
			icon: Bin2,
			label: 'Delete',
			onSelect: () => this.#confirmDelete(edge),
			separated: true,
		},
	];

	edgeRowActions = (edgeId: string): ResourceRowAction[] => {
		const edge = this.#edgesById.get(edgeId);
		return edge ? this.edgeActions(edge) : [];
	};

	create = (): void => {
		void modals.open(CreateEdgeModal, {}, { size: ModalSize.Sheet });
	};

	#confirmStatus(edge: Edge, action: EdgeConfirmAction): void {
		void confirm({
			...edgeConfirmCopy({ edge, action }),
			tone: ConfirmTone.Danger,
			action: () =>
				this.#setStatus.mutateAsync({
					edge,
					status: EDGE_CONFIRM_STATUS[action],
				}),
		});
	}

	#confirmDelete(edge: Edge): void {
		void confirm({
			...deleteEdgeCopy(edge),
			tone: ConfirmTone.Danger,
			friction: { typeName: edge.name },
			action: () => this.#delete.mutateAsync(edge),
		});
	}
}

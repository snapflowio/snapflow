/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSnapshot,
	type Snapshot,
	SnapshotState,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import type { SettledEach } from '#lib/api/client/settle-each.ts';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import { snapshotBuildLogsQueryOptions } from '#lib/api/logs.ts';
import {
	organizationLimitsQueryOptions,
	organizationUsageQueryOptions,
} from '#lib/api/organizations/limits.ts';
import {
	allSnapshotsQueryOptions,
	bulkRemoveSnapshotsMutationOptions,
	bulkSnapshotStateMutationOptions,
	createSnapshotMutationOptions,
	removeSnapshotMutationOptions,
	type SnapshotStateAction,
	snapshotStateMutationOptions,
} from '#lib/api/snapshots.ts';
import type { ResourceBulkAction } from '#lib/components/resource/resource-bulk-action-bar.svelte';
import { ClientPagination } from '#lib/components/resource/resource-client-pagination.svelte.ts';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type {
	ResourceFilterTag,
	ResourceSortConfig,
} from '#lib/components/resource/resource-options.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ResourceSelection } from '#lib/components/resource/resource-selection.svelte.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import BuildLogsSheet, {
	BUILD_LOGS_SHEET,
} from '#lib/features/logs/components/build-logs-sheet.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateSnapshotModal from '#lib/features/snapshots/components/create/create-snapshot-modal.svelte';
import {
	deleteSnapshotCopy,
	deleteSnapshotsCopy,
} from '#lib/features/snapshots/lib/snapshot-confirm-copy.ts';
import {
	isSnapshotState,
	isSnapshotView,
	matchesSnapshot,
	matchesSnapshotView,
	SNAPSHOT_PANEL_PARAM,
	SNAPSHOT_SORT_ACCESSORS,
	SNAPSHOT_SORT_OPTIONS,
	SnapshotView,
	snapshotsSearchSchema,
	snapshotViewSegments,
} from '#lib/features/snapshots/lib/snapshots-list.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { pluralize, sentenceCase } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

const SNAPSHOT_SANDBOX_PARAMS = { create: 'true' } as const;
const CREATE_OPTIONS = { size: ModalSize.Lg } as const;

export class SnapshotsList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(snapshotsSearchSchema);
	readonly #snapshotCreation = new IdempotentSubmission();
	readonly #createSnapshot = createMutation(() =>
		createSnapshotMutationOptions()
	);
	readonly #stateMutation = createMutation(() =>
		snapshotStateMutationOptions()
	);
	readonly #bulkStateMutation = createMutation(() =>
		bulkSnapshotStateMutationOptions()
	);

	readonly search = this.#params.text('search');
	readonly snapshotsQuery = createQuery(() => allSnapshotsQueryOptions());
	readonly usageQuery = createQuery(() => organizationUsageQueryOptions());
	readonly limitsQuery = createQuery(() => organizationLimitsQueryOptions());
	readonly #deleteMutation = createMutation(() =>
		removeSnapshotMutationOptions()
	);
	readonly #bulkDeleteMutation = createMutation(() =>
		bulkRemoveSnapshotsMutationOptions()
	);

	buildLogsTarget = $state.raw<Snapshot | null>(null);
	readonly buildLogsBuilding = $derived.by(
		() =>
			this.snapshotsQuery.data?.some(
				(snapshot) =>
					snapshot.id === this.buildLogsTarget?.id &&
					matchesSnapshotView(snapshot, SnapshotView.Building)
			) ?? false
	);
	readonly buildLogsQuery = createQuery(() => ({
		...snapshotBuildLogsQueryOptions(
			this.buildLogsTarget?.id ?? '',
			this.buildLogsBuilding
		),
		enabled: this.buildLogsTarget !== null,
	}));

	readonly canWrite = $derived(this.#permission.can({ snapshots: ['write'] }));
	readonly canDelete = $derived(
		this.#permission.can({ snapshots: ['delete'] })
	);
	readonly canCreateSandbox = $derived(
		this.#permission.can({ sandboxes: ['write'] })
	);
	readonly states = $derived(this.#params.current.state);
	readonly view = $derived(this.#params.current.view);
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);
	readonly segments = $derived(
		snapshotViewSegments(this.snapshotsQuery.data ?? [])
	);
	readonly snapshots: readonly Snapshot[] = $derived.by(() => {
		const query = this.search.value.trim().toLowerCase();
		const filtered = (this.snapshotsQuery.data ?? []).filter(
			(snapshot) =>
				matchesSnapshot(snapshot, query, this.states) &&
				matchesSnapshotView(snapshot, this.view)
		);
		return sortRows(filtered, this.#sort, SNAPSHOT_SORT_ACCESSORS);
	});
	readonly pagination = new ClientPagination(
		() => this.snapshots,
		() => [this.view, this.states, this.search.value, this.#sort]
	);
	readonly selection = new ResourceSelection(
		() => this.snapshots,
		(snapshot) => snapshot.id,
		(snapshot) => !snapshot.general
	);
	readonly panel = new OpenRowParam(
		() => this.snapshots,
		(snapshot) => snapshot.id,
		{ param: SNAPSHOT_PANEL_PARAM, pushOnSwitch: true }
	);
	readonly #selectedActive = $derived(
		this.selection.selected.filter(
			(snapshot) => snapshot.state === SnapshotState.Active
		)
	);
	readonly #selectedInactive = $derived(
		this.selection.selected.filter(
			(snapshot) => snapshot.state === SnapshotState.Inactive
		)
	);
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			SNAPSHOT_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				void this.#params.update({ sort: column, dir: direction });
			}
		)
	);
	readonly filterTags: ResourceFilterTag[] = $derived(
		this.states.map((state) => ({
			field: 'State',
			value: sentenceCase(state),
			onRemove: () =>
				this.setStates(this.states.filter((value) => value !== state)),
		}))
	);
	readonly narrowingTags: ResourceFilterTag[] = $derived.by(() => {
		const segment = this.segments.find((item) => item.value === this.view);
		if (this.view === SnapshotView.All || !segment) return this.filterTags;
		return [
			{
				field: 'View',
				value: segment.label,
				onRemove: () => this.changeView(SnapshotView.All),
			},
			...this.filterTags,
		];
	});
	readonly bulkActions: ResourceBulkAction[] = $derived.by(() => [
		...(this.canWrite
			? [
					{
						id: 'activate',
						label: 'Activate',
						icon: Play,
						count: this.#selectedInactive.length,
						disabled: this.#selectedInactive.length === 0,
						onSelect: () => this.#changeSelectedState('activate'),
					},
					{
						id: 'deactivate',
						label: 'Deactivate',
						icon: Square,
						count: this.#selectedActive.length,
						disabled: this.#selectedActive.length === 0,
						onSelect: () => this.#changeSelectedState('deactivate'),
					},
				]
			: []),
		...(this.canDelete
			? [
					{
						id: 'delete',
						label: 'Delete',
						icon: Bin2,
						destructive: true,
						disabled: this.selection.selected.length === 0,
						onSelect: () => void this.confirmBulkDelete(),
					},
				]
			: []),
	]);

	readonly canCreate = $derived(
		this.canWrite && this.limitsQuery.data !== undefined
	);

	openCreate = (): void => {
		const limits = this.limitsQuery.data;
		if (!(this.canWrite && limits)) return;
		void modals.open(
			CreateSnapshotModal,
			{ limits, usage: this.usageQuery.data, onCreate: this.#create },
			CREATE_OPTIONS
		);
	};

	openBuildLogs = async (snapshot: Snapshot): Promise<void> => {
		this.buildLogsTarget = snapshot;
		await modals.open(
			BuildLogsSheet,
			{
				title: `Build logs of ${snapshot.name}`,
				filename: `${snapshot.name}-build.log`,
				query: this.buildLogsQuery,
				building: () => this.buildLogsBuilding,
			},
			BUILD_LOGS_SHEET
		);
		this.buildLogsTarget = null;
	};

	setStates = (values: readonly string[]): void => {
		void this.#params.update({ state: values.filter(isSnapshotState) });
	};

	changeView = (value: string): void => {
		if (!isSnapshotView(value)) return;
		void this.#params.update({
			view: value === SnapshotView.All ? undefined : value,
		});
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', state: [], view: undefined });
	};

	startSandbox = (snapshot: Snapshot): void => {
		const params = new URLSearchParams({
			...SNAPSHOT_SANDBOX_PARAMS,
			preset: snapshot.name,
		});
		void goto(`${resolve('/(app)/(dashboard)/sandboxes')}?${params}`);
	};

	quickActions = (snapshot: Snapshot): ResourceRowAction[] => [
		{
			icon: AppWindowTerminal,
			label: 'New sandbox from snapshot',
			visible: this.canCreateSandbox && snapshot.state === SnapshotState.Active,
			onSelect: () => this.startSandbox(snapshot),
		},
	];

	confirmBulkDelete = async (): Promise<void> => {
		const snapshots = this.selection.selected;
		if (snapshots.length === 0) return;
		const result: { settled?: SettledEach<Snapshot> } = {};
		await confirm({
			...deleteSnapshotsCopy(snapshots),
			tone: ConfirmTone.Danger,
			action: async () => {
				result.settled = await this.#bulkDeleteMutation.mutateAsync(snapshots);
			},
		});
		const { settled } = result;
		if (!settled) return;
		this.#keepFailedSelected(settled);
		toastSettled(
			settled,
			`${pluralize(settled.succeeded.length, 'snapshot')} deleted`
		);
	};

	confirmDelete = async (snapshot: Snapshot): Promise<void> => {
		const removed = await confirm({
			...deleteSnapshotCopy(snapshot),
			tone: ConfirmTone.Danger,
			action: () => this.#deleteMutation.mutateAsync(snapshot),
		});
		if (!removed) return;
		if (this.panel.openId === snapshot.id) this.panel.close();
		toast.success(`Deleting ${snapshot.name}`);
	};

	#create = async (body: CreateSnapshot): Promise<void> => {
		await this.#snapshotCreation.send(body, (headers) =>
			this.#createSnapshot.mutateAsync({ body, headers })
		);
	};

	rowActions = (snapshot: Snapshot): ResourceRowAction[] => [
		{
			icon: Play,
			label: 'Activate',
			onSelect: () => this.#changeState('activate', snapshot),
			visible: this.canWrite && snapshot.state === SnapshotState.Inactive,
		},
		{
			icon: Square,
			label: 'Deactivate',
			onSelect: () => this.#changeState('deactivate', snapshot),
			visible: this.canWrite && snapshot.state === SnapshotState.Active,
		},
		{
			icon: Scroll,
			label: 'Build logs',
			onSelect: () => void this.openBuildLogs(snapshot),
			visible: Boolean(snapshot.buildInfo),
		},
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(snapshot.id, 'snapshot ID'),
		},
		{
			icon: Bin2,
			label: 'Delete',
			onSelect: () => void this.confirmDelete(snapshot),
			separated: true,
			visible: this.canDelete && !snapshot.general,
		},
	];

	contextActions = (rowId: string | null): ResourceRowAction[] =>
		this.selection.contextActions(rowId, {
			empty: () => [
				{
					icon: Plus,
					label: 'New snapshot',
					onSelect: this.openCreate,
					visible: this.canWrite,
				},
			],
			bulk: this.bulkActions,
			noun: 'snapshot',
			row: this.rowActions,
		});

	#changeState(action: SnapshotStateAction, snapshot: Snapshot): void {
		this.#stateMutation.mutate(
			{ action, snapshot },
			{
				onSuccess: (requested) =>
					toast.success(`Snapshot ${requested} requested`),
			}
		);
	}

	#changeSelectedState(action: SnapshotStateAction): void {
		const targets =
			action === 'activate' ? this.#selectedInactive : this.#selectedActive;
		if (targets.length === 0) return;
		this.#bulkStateMutation.mutate(
			{ action, snapshots: targets },
			{
				onSuccess: ({ action: requested, settled }) => {
					this.#keepFailedSelected(settled);
					toastSettled(
						settled,
						`${pluralize(settled.succeeded.length, 'snapshot')} ${requested}d`
					);
				},
			}
		);
	}

	#keepFailedSelected({ failed }: SettledEach<Snapshot>): void {
		this.selection.ids = failed.map(({ item }) => item.id);
	}
}

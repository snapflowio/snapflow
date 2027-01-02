/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Volume } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import type { SettledEach } from '#lib/api/client/settle-each.ts';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import {
	allVolumesQueryOptions,
	bulkDeleteVolumesMutationOptions,
	deleteVolumeMutationOptions,
	deleteVolumeOldDiskMutationOptions,
	restoreVolumeMutationOptions,
	updateVolumeMutationOptions,
} from '#lib/api/volumes.ts';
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
import {
	ACKNOWLEDGE_FRICTION,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateVolumeModal from '#lib/features/volumes/components/create-volume-modal.svelte';
import GrowVolumeModal from '#lib/features/volumes/components/grow-volume-modal.svelte';
import {
	canRestoreVolume,
	hasVolumeBackup,
	NO_BACKUP_REASON,
} from '#lib/features/volumes/lib/volume-backup.ts';
import {
	deleteOldDiskCopy,
	deleteVolumeCopy,
	deleteVolumesCopy,
	restoreVolumeCopy,
} from '#lib/features/volumes/lib/volume-confirm-copy.ts';
import { canGrowVolume } from '#lib/features/volumes/lib/volume-size.ts';
import {
	isVolumeState,
	isVolumeView,
	matchesVolume,
	matchesVolumeView,
	VOLUME_PANEL_PARAM,
	VOLUME_SORT_ACCESSORS,
	VOLUME_SORT_OPTIONS,
	VolumeView,
	volumesSearchSchema,
	volumeViewSegments,
} from '#lib/features/volumes/lib/volumes-list.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { pluralize, sentenceCase } from '#lib/utils/text.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import Scaling from '~icons/keyline-icons/scaling-two-tone';

const GROW_COPY = {
	title: 'Grow volume',
	description:
		'Grow a volume while nothing uses it. Service data volumes grow on the Storage page of the service.',
	submitLabel: 'Grow volume',
} as const;

export class VolumesList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(volumesSearchSchema);

	readonly search = this.#params.text('search');
	readonly volumesQuery = createQuery(() => allVolumesQueryOptions());
	readonly #deleteMutation = createMutation(() =>
		deleteVolumeMutationOptions()
	);
	readonly #restoreSubmission = new IdempotentSubmission();
	readonly #restoreMutation = createMutation(() =>
		restoreVolumeMutationOptions(this.#restoreSubmission)
	);
	readonly updateMutation = createMutation(() => updateVolumeMutationOptions());
	readonly #growMutation = createMutation(() => updateVolumeMutationOptions());
	readonly #oldDiskMutation = createMutation(() =>
		deleteVolumeOldDiskMutationOptions()
	);
	readonly #bulkDeleteMutation = createMutation(() =>
		bulkDeleteVolumesMutationOptions()
	);

	readonly canWrite = $derived(this.#permission.can({ volumes: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ volumes: ['delete'] }));
	readonly states = $derived(this.#params.current.state);
	readonly view = $derived(this.#params.current.view);
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);
	readonly segments = $derived(
		volumeViewSegments(this.volumesQuery.data ?? [])
	);
	readonly volumes: readonly Volume[] = $derived.by(() => {
		const query = this.search.value.trim().toLowerCase();
		const filtered = (this.volumesQuery.data ?? []).filter(
			(volume) =>
				matchesVolume(volume, query, this.states) &&
				matchesVolumeView(volume, this.view)
		);
		return sortRows(filtered, this.#sort, VOLUME_SORT_ACCESSORS);
	});
	readonly pagination = new ClientPagination(
		() => this.volumes,
		() => [this.view, this.states, this.search.value, this.#sort]
	);
	readonly selection = new ResourceSelection(
		() => this.volumes,
		(volume) => volume.id
	);
	readonly panel = new OpenRowParam(
		() => this.volumes,
		(volume) => volume.id,
		{ param: VOLUME_PANEL_PARAM, pushOnSwitch: true }
	);
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			VOLUME_SORT_OPTIONS,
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
		if (this.view === VolumeView.All || !segment) return this.filterTags;
		return [
			{
				field: 'View',
				value: segment.label,
				onRemove: () => this.changeView(VolumeView.All),
			},
			...this.filterTags,
		];
	});
	readonly bulkActions: ResourceBulkAction[] = $derived.by(() =>
		this.canDelete
			? [
					{
						id: 'delete',
						label: 'Delete',
						icon: Bin2,
						destructive: true,
						shortcut: 'del',
						onSelect: () => void this.confirmBulkDelete(),
					},
				]
			: []
	);

	openCreate = (): void => {
		void modals.open(CreateVolumeModal, {});
	};

	changeView = (value: string): void => {
		if (!isVolumeView(value)) return;
		void this.#params.update({
			view: value === VolumeView.All ? undefined : value,
		});
	};

	setStates = (values: readonly string[]): void => {
		void this.#params.update({ state: values.filter(isVolumeState) });
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', state: [], view: undefined });
	};

	confirmBulkDelete = async (): Promise<void> => {
		const volumes = this.selection.selected;
		if (volumes.length === 0) return;
		const result: { settled?: SettledEach<Volume> } = {};
		await confirm({
			...deleteVolumesCopy(volumes),
			tone: ConfirmTone.Danger,
			friction: ACKNOWLEDGE_FRICTION,
			action: async () => {
				result.settled = await this.#bulkDeleteMutation.mutateAsync(volumes);
			},
		});
		const { settled } = result;
		if (!settled) return;
		this.selection.ids = settled.failed.map(({ item }) => item.id);
		toastSettled(
			settled,
			`${pluralize(settled.succeeded.length, 'volume')} deleted`
		);
	};

	confirmDelete = async (volume: Volume): Promise<void> => {
		const deleted = await confirm({
			...deleteVolumeCopy(volume),
			tone: ConfirmTone.Danger,
			friction: { typeName: volume.name },
			action: () => this.#deleteMutation.mutateAsync(volume),
		});
		if (!deleted) return;
		if (this.panel.openId === volume.id) this.panel.close();
		toast.success(`Deleted ${volume.name}`);
	};

	confirmRestore = (volume: Volume): void => {
		void confirm({
			...restoreVolumeCopy(volume),
			tone: ConfirmTone.Danger,
			friction: ACKNOWLEDGE_FRICTION,
			action: () => this.#restoreMutation.mutateAsync(volume),
		});
	};

	openGrow = (volume: Volume): void => {
		void modals.open(GrowVolumeModal, {
			...GROW_COPY,
			volume,
			onGrow: (targetSizeGiB: number) =>
				this.#growMutation.mutateAsync({ volume, body: { targetSizeGiB } }),
		});
	};

	requestOldDiskDeletion = (volume: Volume): void => {
		void confirm({
			...deleteOldDiskCopy(volume),
			tone: ConfirmTone.Danger,
			friction: ACKNOWLEDGE_FRICTION,
			action: () => this.#oldDiskMutation.mutateAsync(volume),
		});
	};

	setBackupEnabled = (volume: Volume, backupEnabled: boolean): void => {
		this.updateMutation.mutate({ volume, body: { backupEnabled } });
	};

	rowActions = (volume: Volume): ResourceRowAction[] => [
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(volume.id, 'volume ID'),
		},
		{
			icon: Scaling,
			label: 'Grow',
			onSelect: () => this.openGrow(volume),
			visible: this.canWrite && canGrowVolume(volume),
		},
		{
			icon: History,
			label: 'Restore latest backup',
			onSelect: () => this.confirmRestore(volume),
			disabled: !hasVolumeBackup(volume),
			disabledReason: hasVolumeBackup(volume) ? undefined : NO_BACKUP_REASON,
			visible: this.canWrite && canRestoreVolume(volume),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			onSelect: () => void this.confirmDelete(volume),
			visible: this.canDelete,
		},
	];

	contextActions = (rowId: string | null): ResourceRowAction[] =>
		this.selection.contextActions(rowId, {
			empty: () => [
				{
					icon: Plus,
					label: 'New volume',
					onSelect: this.openCreate,
					visible: this.canWrite,
				},
			],
			bulk: this.bulkActions,
			noun: 'volume',
			row: this.rowActions,
		});
}

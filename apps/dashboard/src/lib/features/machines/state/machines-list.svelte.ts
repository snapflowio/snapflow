/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostMachine, Machine } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import type { SettledEach } from '#lib/api/client/settle-each.ts';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import { allHostMachinesQueryOptions } from '#lib/api/listings.ts';
import {
	allMachinesQueryOptions,
	bulkDeleteMachinesMutationOptions,
	deleteMachineMutationOptions,
	organizationMachineOperations,
	revokeMachineIdentityMutationOptions,
	toggleMachineSchedulingMutationOptions,
	updateMachineDrainingMutationOptions,
} from '#lib/api/machines/machines.ts';
import { hostMachineEarningsQueryOptions } from '#lib/api/settlement/host-earnings.ts';
import type { ResourceBulkAction } from '#lib/components/resource/resource-bulk-action-bar.svelte';
import type {
	ResourceFilterTag,
	ResourceSegment,
	ResourceSortConfig,
} from '#lib/components/resource/resource-options.ts';
import type { ResourceRefreshInterval } from '#lib/components/resource/resource-refresh.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ResourceSelection } from '#lib/components/resource/resource-selection.svelte.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	locationOptions,
	summarizeLocations,
} from '#lib/features/locations/lib/location-format.ts';
import {
	deleteMachineCopy,
	deleteMachinesCopy,
	drainMachineCopy,
	revokeMachineCopy,
} from '#lib/features/machines/lib/list/machine-confirm-copy.ts';
import {
	CLEARED_MACHINE_FILTERS,
	filterMachines,
	isMachineListView,
	isMachineSortColumn,
	MACHINE_SORT_OPTIONS,
	type MachineFilterPatch,
	type MachineListParams,
	type MachineListView,
	machineFilterTags,
	machineListSchema,
	machineListSegments,
} from '#lib/features/machines/lib/list/machine-list-params.ts';
import {
	type MachineActionHandlers,
	machineRowActions,
} from '#lib/features/machines/lib/list/machine-row-actions.ts';
import {
	MACHINE_DELETE_REQUIRES_PAUSE,
	machineDeletable,
	machineWithdrawalMessage,
} from '#lib/features/machines/lib/machine-format.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

export class MachinesList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(machineListSchema);
	readonly #schedulingMutation = createMutation(() =>
		toggleMachineSchedulingMutationOptions()
	);

	readonly search = this.#params.text('search');
	readonly drainingMutation = createMutation(() =>
		updateMachineDrainingMutationOptions(organizationMachineOperations)
	);
	readonly deleteMutation = createMutation(() =>
		deleteMachineMutationOptions(organizationMachineOperations)
	);
	readonly bulkDeleteMutation = createMutation(() =>
		bulkDeleteMachinesMutationOptions(organizationMachineOperations)
	);
	readonly revokeMutation = createMutation(() =>
		revokeMachineIdentityMutationOptions()
	);

	readonly #pendingIds: ReadonlySet<string> = $derived(
		new Set(
			[
				this.#schedulingMutation.isPending
					? this.#schedulingMutation.variables?.id
					: undefined,
				this.drainingMutation.isPending
					? this.drainingMutation.variables?.machine.id
					: undefined,
				this.deleteMutation.isPending
					? this.deleteMutation.variables?.id
					: undefined,
				this.revokeMutation.isPending
					? this.revokeMutation.variables?.id
					: undefined,
			].filter((id) => id !== undefined)
		)
	);

	refreshInterval = $state<ResourceRefreshInterval>(false);

	readonly canWrite = $derived(this.#permission.can({ machines: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ machines: ['delete'] }));
	readonly #canReadListings = $derived(
		this.#permission.can({ listings: ['read'] })
	);
	readonly #canReadPayouts = $derived(
		this.#permission.can({ payouts: ['read'] })
	);

	readonly machinesQuery = createQuery(() => ({
		...allMachinesQueryOptions(),
		refetchInterval: this.refreshInterval,
	}));
	readonly #hostsQuery = createQuery(() => ({
		...allHostMachinesQueryOptions(),
		enabled: this.#canReadListings,
		refetchInterval: this.refreshInterval,
	}));
	readonly #earningsQuery = createQuery(() => ({
		...hostMachineEarningsQueryOptions(),
		enabled: this.#canReadPayouts,
	}));

	readonly params: MachineListParams = $derived(this.#params.current);
	readonly #allMachines: readonly Machine[] = $derived(
		this.machinesQuery.data ?? []
	);
	readonly hostsById: ReadonlyMap<string, HostMachine> = $derived(
		new Map((this.#hostsQuery.data ?? []).map((host) => [host.machineId, host]))
	);
	readonly earnedById: ReadonlyMap<string, string> = $derived(
		new Map(
			(this.#earningsQuery.data ?? []).map((earnings) => [
				earnings.machineId,
				earnings.postedMicroUsd,
			])
		)
	);
	readonly showsListing = $derived(this.#canReadListings);
	readonly showsEarnings = $derived(this.#canReadPayouts);
	readonly locationFilterOptions = $derived.by(() =>
		locationOptions(
			summarizeLocations(this.#allMachines.map((machine) => machine.location))
		)
	);
	readonly segments: ResourceSegment<MachineListView>[] = $derived(
		machineListSegments(this.#allMachines)
	);
	readonly filterTags: ResourceFilterTag[] = $derived.by(() =>
		machineFilterTags(this.#params.current).map((tag) => ({
			field: tag.field,
			value: tag.value,
			onRemove: () =>
				void this.#params.update({
					[tag.key]: CLEARED_MACHINE_FILTERS[tag.key],
				}),
		}))
	);
	readonly machines: Machine[] = $derived.by(() =>
		filterMachines(
			this.#allMachines,
			{ ...this.#params.current, search: this.search.value },
			this.hostsById
		)
	);
	readonly selection = new ResourceSelection(
		() => this.machines,
		(machine) => machine.id
	);
	readonly narrowingCount = $derived(
		this.filterTags.length || Number(this.#allMachines.length > 0)
	);
	readonly sort = $derived(
		this.#params.current.sort
			? {
					column: this.#params.current.sort,
					direction: this.#params.current.dir,
				}
			: undefined
	);
	readonly sortConfig: ResourceSortConfig = $derived.by(() => ({
		options: MACHINE_SORT_OPTIONS,
		active: this.sort ?? null,
		onSort: (column, dir) => {
			if (isMachineSortColumn(column))
				void this.#params.update({ sort: column, dir });
		},
		onClear: () => void this.#params.update({ sort: null, dir: 'desc' }),
	}));
	readonly handlers: MachineActionHandlers = $derived.by(() => ({
		onOpen: (target: Machine) => this.openMachine(target.id),
		onToggleScheduling: this.canWrite
			? (target: Machine) => this.#schedulingMutation.mutate(target)
			: undefined,
		onDrainingChange: this.canWrite ? this.requestDrainingChange : undefined,
		onRevokeIdentity: this.canDelete ? this.requestRevoke : undefined,
		onDelete: this.canDelete ? this.requestDelete : undefined,
	}));
	contextActions = (rowId: string | null): ResourceRowAction[] =>
		this.selection.contextActions(rowId, {
			empty: () => [
				{
					icon: Plus,
					label: 'Add machine',
					onSelect: this.openAdd,
					visible: this.canWrite,
				},
			],
			bulk: this.bulkActions,
			noun: 'machine',
			row: this.rowActions,
		});
	readonly bulkActions: ResourceBulkAction[] = $derived.by(() =>
		this.canDelete
			? [
					{
						id: 'delete',
						label: 'Delete',
						icon: Bin2,
						destructive: true,
						onSelect: this.requestBulkDelete,
					},
				]
			: []
	);

	openAdd = (): void => {
		void goto(resolve(Path.MACHINES_ADD));
	};

	isPending = (machine: Machine): boolean => this.#pendingIds.has(machine.id);

	rowActions = (machine: Machine): ResourceRowAction[] =>
		machineRowActions(machine, {
			...this.handlers,
			pending: this.isPending(machine),
		});

	openMachine = (machineId: string): void => {
		void goto(
			resolve('/(app)/(dashboard)/machines/[machineId]', { machineId })
		);
	};

	openHealth = (machine: Machine): void => {
		void goto(
			resolve('/(app)/(dashboard)/machines/[machineId]/health', {
				machineId: machine.id,
			})
		);
	};

	setView = (view: string): void => {
		if (isMachineListView(view)) void this.#params.update({ view });
	};

	updateFilters = (patch: MachineFilterPatch): void => {
		void this.#params.update(patch);
	};

	clearFilters = (): void => {
		void this.#params.update(CLEARED_MACHINE_FILTERS);
	};

	clearQuery = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', ...CLEARED_MACHINE_FILTERS });
	};

	requestBulkDelete = (): void => {
		const { selected } = this.selection;
		const targets = selected.filter(machineDeletable);
		if (targets.length < selected.length)
			toast.info(MACHINE_DELETE_REQUIRES_PAUSE);
		const [single] = targets;
		if (targets.length === 1 && single) {
			this.requestDelete(single);
			return;
		}
		if (targets.length > 0) void this.#requestDeleteMany(targets);
	};

	requestDrainingChange = (machine: Machine): void => {
		if (machine.draining) {
			this.drainingMutation.mutate(
				{ draining: false, machine },
				{ onSuccess: () => toast.success(machineWithdrawalMessage(false)) }
			);
			return;
		}
		void confirm({
			...drainMachineCopy(machine),
			tone: ConfirmTone.Danger,
			friction: { typeName: machine.name },
			action: async () => {
				await this.drainingMutation.mutateAsync({ draining: true, machine });
				toast.success(machineWithdrawalMessage(true));
			},
		});
	};

	requestDelete = (machine: Machine): void => {
		void confirm({
			...deleteMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.deleteMutation.mutateAsync(machine);
				this.selection.ids = this.selection.ids.filter(
					(id) => id !== machine.id
				);
			},
		});
	};

	requestRevoke = (machine: Machine): void => {
		void confirm({
			...revokeMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: () => this.revokeMutation.mutateAsync(machine),
		});
	};

	#requestDeleteMany = async (targets: readonly Machine[]): Promise<void> => {
		const outcome: { settled?: SettledEach<Machine> } = {};
		await confirm({
			...deleteMachinesCopy(targets),
			tone: ConfirmTone.Danger,
			action: async () => {
				outcome.settled = await this.bulkDeleteMutation.mutateAsync(targets);
			},
		});
		const { settled } = outcome;
		if (!settled) return;
		const { succeeded } = settled;
		const deleted = new Set(succeeded.map((machine) => machine.id));
		this.selection.ids = this.selection.ids.filter((id) => !deleted.has(id));
		toastSettled(settled, `${pluralize(succeeded.length, 'machine')} deleted`);
	};
}

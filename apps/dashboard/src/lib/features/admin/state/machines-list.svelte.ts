/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Machine,
	type MachineFull,
	type MachineRevocationStatus,
	MachineState,
} from '@snapflow/api-client';
import { STAFF_PAUSE_REASON_MAX_LENGTH } from '@snapflow/schemas/machine/constants/staff-pause.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllMachinesQueryOptions,
	adminMachineOperations,
	deleteMachineMutationOptions,
	liftMachinePauseMutationOptions,
	pauseMachineByStaffMutationOptions,
	updateMachineDrainingMutationOptions,
} from '#lib/api/machines/machines.ts';
import type { ResourceRefreshInterval } from '#lib/components/resource/resource-refresh.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import {
	adminFilter,
	adminFilterOptions,
} from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	decommissionMachineCopy,
	deleteAdminMachineCopy,
	MACHINE_FILTER_KEYS,
	MACHINE_REVOCATION_OPTIONS,
	MACHINE_SCHEDULING_LABELS,
	MACHINE_SORT_OPTIONS,
	MACHINE_STATE_OPTIONS,
	machineRevocationFilter,
	machinesSearchSchema,
} from '#lib/features/admin/lib/lists/machines-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import {
	locationLabel,
	locationOptions,
	matchesLocation,
	summarizeLocations,
} from '#lib/features/locations/lib/location-format.ts';
import {
	machineDrainingActionLabel,
	machineDrainingMessage,
} from '#lib/features/machines/lib/machine-format.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import PowerOff from '~icons/keyline-icons/power-off-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';

export class AdminMachinesList {
	readonly #params = new SearchParams(machinesSearchSchema);
	readonly #pause = createMutation(() => pauseMachineByStaffMutationOptions());
	readonly #liftPause = createMutation(() => liftMachinePauseMutationOptions());

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: MACHINE_SORT_OPTIONS,
		filterKeys: MACHINE_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'state',
				label: 'Status',
				options: MACHINE_STATE_OPTIONS,
				values: this.#params.current.state,
				onChange: (state) => void this.#params.update({ state }),
			}),
			adminFilter({
				id: 'location',
				label: 'Location',
				options: this.#locationFilterOptions,
				values: this.#params.current.location,
				onChange: (location) => void this.#params.update({ location }),
			}),
			adminFilter({
				id: 'scheduling',
				label: 'Scheduling',
				options: adminFilterOptions(MACHINE_SCHEDULING_LABELS),
				values: this.#params.current.scheduling,
				onChange: (scheduling) => void this.#params.update({ scheduling }),
			}),
			adminFilter({
				id: 'revocation',
				label: 'Revocation',
				options: MACHINE_REVOCATION_OPTIONS,
				values: this.#params.current.revocation,
				onChange: (revocation) => void this.#params.update({ revocation }),
			}),
		],
	});

	refreshInterval = $state<ResourceRefreshInterval>(false);

	readonly machinesQuery = createQuery(() => ({
		...adminAllMachinesQueryOptions(),
		refetchInterval: this.refreshInterval,
	}));
	readonly #draining = createMutation(() =>
		updateMachineDrainingMutationOptions(adminMachineOperations)
	);
	readonly #delete = createMutation(() =>
		deleteMachineMutationOptions(adminMachineOperations)
	);

	readonly #allMachines: readonly MachineFull[] = $derived.by(
		() => this.machinesQuery.data ?? []
	);
	readonly #machinesById = $derived.by(
		() => new Map(this.#allMachines.map((machine) => [machine.id, machine]))
	);
	readonly #locationFilterOptions = $derived.by(() =>
		locationOptions(
			summarizeLocations(this.#allMachines.map((machine) => machine.location))
		)
	);
	readonly machines: readonly MachineFull[] = $derived.by(() =>
		this.#allMachines.filter(
			(machine) =>
				matchesSearch(this.controls.search.value, [
					machine.id,
					machine.name,
					machine.organizationId,
					locationLabel(machine.location),
				]) &&
				matchesFilter(this.#params.current.state, machine.state) &&
				matchesLocation(machine.location, this.#params.current.location) &&
				matchesFilter(
					this.#params.current.scheduling,
					machine.unschedulable ? 'paused' : 'available'
				) &&
				matchesFilter(
					this.#params.current.revocation,
					machineRevocationFilter(machine)
				)
		)
	);

	readonly panel = new OpenRowParam(
		() => this.machines,
		(machine) => machine.id
	);

	revocationOf = (machineId: string): MachineRevocationStatus | null =>
		this.#machinesById.get(machineId)?.revocation ?? null;

	machineActions = (machine: Machine): ResourceRowAction[] => {
		const lifecycle = machine.state !== MachineState.Decommissioned;
		return [
			{
				icon: Pause,
				label: 'Pause machine',
				onSelect: () => this.#openPause(machine),
				visible: lifecycle && !machine.staffPauseReason,
			},
			{
				icon: Play,
				label: 'Lift pause',
				onSelect: () => this.#liftPause.mutate(machine),
				visible: lifecycle && Boolean(machine.staffPauseReason),
			},
			{
				icon: machine.draining ? RotateCcw : PowerOff,
				label: machineDrainingActionLabel(machine),
				onSelect: () => {
					if (machine.draining) this.setDraining(machine, false);
					else this.#confirmDecommission(machine);
				},
				visible: lifecycle,
			},
			{ icon: Copy, label: 'Copy ID', onSelect: () => copyId(machine.id) },
			{
				icon: Bin2,
				label: 'Delete',
				onSelect: () => this.#confirmDelete(machine),
				separated: true,
			},
		];
	};

	machineRowActions = (machineId: string): ResourceRowAction[] => {
		const machine = this.#machinesById.get(machineId);
		return machine ? this.machineActions(machine) : [];
	};

	setRefreshInterval = (interval: ResourceRefreshInterval): void => {
		this.refreshInterval = interval;
	};

	setDraining = (machine: Machine, draining: boolean): void => {
		this.#draining.mutate(
			{ draining, machine },
			{ onSuccess: () => toast.success(machineDrainingMessage(draining)) }
		);
	};

	#openPause(machine: Machine): void {
		void modals.open(AdminReasonModal, {
			title: 'Pause machine',
			description: `${machine.name} takes no new sandboxes or services until an administrator lifts the pause. What already runs on it keeps running. The host cannot resume it.`,
			placeholder: 'Shown to the host',
			confirmLabel: 'Pause machine',
			destructive: true,
			maxLength: STAFF_PAUSE_REASON_MAX_LENGTH,
			onSubmit: (reason: string) =>
				this.#pause.mutateAsync({ machine, reason }),
		});
	}

	#confirmDecommission(machine: Machine): void {
		void confirm({
			...decommissionMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.#draining.mutateAsync({ draining: true, machine });
				toast.success(machineDrainingMessage(true));
			},
		});
	}

	#confirmDelete(machine: Machine): void {
		void confirm({
			...deleteAdminMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: () => this.#delete.mutateAsync(machine),
		});
	}
}

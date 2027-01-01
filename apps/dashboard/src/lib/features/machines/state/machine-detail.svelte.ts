/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostMachine,
	type MachineFull,
	MachineState,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { allHostMachinesQueryOptions } from '#lib/api/listings.ts';
import { ispComplaintsQueryOptions } from '#lib/api/machines/isp-complaints.ts';
import {
	deleteMachineMutationOptions,
	machineQueryOptions,
	machineTrustQueryOptions,
	organizationMachineOperations,
	revokeMachineIdentityMutationOptions,
	toggleMachineSchedulingMutationOptions,
	updateMachineDrainingMutationOptions,
} from '#lib/api/machines/machines.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import {
	type SidebarHint,
	SidebarHintTone,
	type SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	deleteMachineCopy,
	drainMachineCopy,
	revokeMachineCopy,
} from '#lib/features/machines/lib/list/machine-confirm-copy.ts';
import { machineRowActions } from '#lib/features/machines/lib/list/machine-row-actions.ts';
import {
	machineSchedulingActionLabel,
	machineWithdrawalMessage,
	staffPauseNotice,
} from '#lib/features/machines/lib/machine-format.ts';
import { machinePaneGroups } from '#lib/features/machines/lib/machine-navigation.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';

export class MachineDetail {
	readonly query;
	readonly trust;
	readonly complaints;
	readonly #machineId: () => string;
	readonly #permission = getOrganizationPermission();
	readonly #scheduling = createMutation(() =>
		toggleMachineSchedulingMutationOptions()
	);
	readonly draining = createMutation(() =>
		updateMachineDrainingMutationOptions(organizationMachineOperations)
	);
	readonly remove = createMutation(() =>
		deleteMachineMutationOptions(organizationMachineOperations)
	);
	readonly revoke = createMutation(() =>
		revokeMachineIdentityMutationOptions()
	);
	readonly canWrite = $derived(this.#permission.can({ machines: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ machines: ['delete'] }));
	readonly canReadListings = $derived(
		this.#permission.can({ listings: ['read'] })
	);
	readonly canWriteListings = $derived(
		this.#permission.can({ listings: ['write'] })
	);
	readonly hostMachines = createQuery(() => ({
		...allHostMachinesQueryOptions(),
		enabled: this.canReadListings,
	}));
	readonly pending = $derived(
		this.#scheduling.isPending ||
			this.draining.isPending ||
			this.remove.isPending ||
			this.revoke.isPending
	);

	readonly host: HostMachine | undefined = $derived.by(() => {
		const machineId = this.query.data?.id;
		return machineId
			? this.hostMachines.data?.find((host) => host.machineId === machineId)
			: undefined;
	});

	readonly paneGroups: readonly SidebarPaneGroup[] = $derived.by(() =>
		machinePaneGroups({
			machineId: this.#machineId(),
			routeId: page.route.id,
			canOpen: this.#canOpen,
			hint: this.#hint,
		})
	);

	readonly headerActions: HeaderAction[] = $derived.by(() => {
		const machine = this.query.data;
		if (!machine) return [];
		return [
			{
				id: 'scheduling',
				label: machineSchedulingActionLabel(machine),
				icon: machine.unschedulable ? Play : Pause,
				onSelect: this.toggleScheduling,
				disabled: this.pending || Boolean(machine.staffPauseReason),
				disabledReason: staffPauseNotice(machine),
				visible: this.canWrite && machine.state !== MachineState.Decommissioned,
			},
		];
	});

	readonly menuActions: ResourceRowAction[] = $derived.by(() => {
		const machine = this.query.data;
		if (!machine) return [];
		return machineRowActions(machine, {
			onDrainingChange: this.canWrite ? this.requestDrainingChange : undefined,
			onRevokeIdentity: this.canDelete ? this.requestRevoke : undefined,
			onDelete: this.canDelete ? this.requestDelete : undefined,
			pending: this.pending,
		});
	});

	constructor(machineId: () => string) {
		this.#machineId = machineId;
		this.query = createQuery(() => machineQueryOptions(machineId()));
		this.trust = createQuery(() => machineTrustQueryOptions(machineId()));
		this.complaints = createQuery(() => ispComplaintsQueryOptions(machineId()));
	}

	get machine(): MachineFull {
		const machine = this.query.data;
		if (!machine) {
			throw new Error('The machine detail was read before the machine loaded');
		}
		return machine;
	}

	#canOpen = (target: MachinePage): boolean => {
		switch (target) {
			case MachinePage.Listing:
				return this.canReadListings;
			case MachinePage.Settings:
				return this.canWrite;
			default:
				return true;
		}
	};

	#hint = (target: MachinePage): SidebarHint | undefined => {
		const count = this.complaints.data?.length;
		if (target !== MachinePage.Complaints || !count) return undefined;
		return {
			tone: SidebarHintTone.Count,
			value: count,
			label: pluralize(count, 'complaint'),
		};
	};

	refresh = async (): Promise<void> => {
		await Promise.all([this.query.refetch(), this.trust.refetch()]);
	};

	toggleScheduling = (): void => {
		this.#scheduling.mutate(this.machine, {
			onSuccess: () => void this.refresh(),
		});
	};

	#drainingChanged = (draining: boolean): void => {
		toast.success(machineWithdrawalMessage(draining));
		void this.refresh();
	};

	requestDrainingChange = (): void => {
		const machine = this.machine;
		if (machine.draining) {
			this.draining.mutate(
				{ draining: false, machine },
				{ onSuccess: () => this.#drainingChanged(false) }
			);
			return;
		}
		void confirm({
			...drainMachineCopy(machine),
			tone: ConfirmTone.Danger,
			friction: { typeName: machine.name },
			action: async () => {
				await this.draining.mutateAsync({ draining: true, machine });
				this.#drainingChanged(true);
			},
		});
	};

	requestDelete = (): void => {
		const machine = this.machine;
		void confirm({
			...deleteMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.remove.mutateAsync(machine);
				void goto(resolve(Path.MACHINES));
			},
		});
	};

	requestRevoke = (): void => {
		const machine = this.machine;
		void confirm({
			...revokeMachineCopy(machine),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.revoke.mutateAsync(machine);
				void this.refresh();
			},
		});
	};
}

export const [getMachineDetail, setMachineDetail] =
	createContext<MachineDetail>();

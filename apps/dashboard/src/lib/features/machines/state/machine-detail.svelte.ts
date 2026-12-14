/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import Pause from '@lucide/svelte/icons/pause';
import {
	type HostMachine,
	type Machine,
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
import Play from '#lib/components/icons/play.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	machineSchedulingActionLabel,
	machineWithdrawalMessage,
} from '#lib/features/machines/lib/machine-format.ts';
import { machineRowActions } from '#lib/features/machines/lib/machine-row-actions.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

type MachineConfirm = 'delete' | 'drain' | 'revoke';

export class MachineDetail {
	readonly query;
	readonly trust;
	readonly complaints;
	readonly #permission = getOrganizationPermission();
	readonly #scheduling = createMutation(() =>
		toggleMachineSchedulingMutationOptions(organizationMachineOperations)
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
	confirming = $state<MachineConfirm | null>(null);
	#pageActions = $state.raw<readonly HeaderAction[]>([]);

	readonly host: HostMachine | undefined = $derived.by(() => {
		const machineId = this.query.data?.id;
		return machineId
			? this.hostMachines.data?.find((host) => host.machineId === machineId)
			: undefined;
	});

	get complaintCount(): number | undefined {
		return this.complaints.data?.length;
	}

	readonly headerActions: HeaderAction[] = $derived.by(() => {
		const machine = this.query.data;
		if (!machine) return [];
		return [
			{
				id: 'scheduling',
				label: machineSchedulingActionLabel(machine),
				icon: machine.unschedulable ? Play : Pause,
				onSelect: this.toggleScheduling,
				disabled: this.pending,
				visible: this.canWrite && machine.state !== MachineState.Decommissioned,
			},
			...this.#pageActions,
		];
	});

	readonly menuActions: ResourceRowAction[] = $derived.by(() => {
		const machine = this.query.data;
		if (!machine) return [];
		return machineRowActions(machine, {
			onDrainingChange: this.canWrite ? this.requestDrainingChange : undefined,
			onRevokeIdentity: this.canDelete
				? () => (this.confirming = 'revoke')
				: undefined,
			onDelete: this.canDelete ? () => (this.confirming = 'delete') : undefined,
			pending: this.pending,
		});
	});

	constructor(machineId: () => string) {
		this.query = createQuery(() => machineQueryOptions(machineId()));
		this.trust = createQuery(() => machineTrustQueryOptions(machineId()));
		this.complaints = createQuery(() => ispComplaintsQueryOptions(machineId()));
	}

	get machine(): Machine {
		const machine = this.query.data;
		if (!machine) {
			throw new Error('The machine detail was read before the machine loaded');
		}
		return machine;
	}

	usePageActions = (actions: () => readonly HeaderAction[]): void => {
		$effect(() => {
			this.#pageActions = actions();
			return () => {
				this.#pageActions = [];
			};
		});
	};

	refresh = async (): Promise<void> => {
		await Promise.all([this.query.refetch(), this.trust.refetch()]);
	};

	toggleScheduling = (): void => {
		this.#scheduling.mutate(this.machine, {
			onSuccess: () => void this.refresh(),
		});
	};

	setDraining = (draining: boolean): void => {
		this.draining.mutate(
			{ draining, machine: this.machine },
			{
				onSuccess: () => {
					this.confirming = null;
					toast.success(machineWithdrawalMessage(draining));
					void this.refresh();
				},
			}
		);
	};

	requestDrainingChange = (): void => {
		if (this.machine.draining) this.setDraining(false);
		else this.confirming = 'drain';
	};

	deleteMachine = (): void => {
		this.remove.mutate(this.machine, {
			onSuccess: () => {
				this.confirming = null;
				void goto(resolve(Path.MACHINES));
			},
		});
	};

	revokeIdentity = (): void => {
		this.revoke.mutate(this.machine, {
			onSuccess: () => {
				this.confirming = null;
				void this.refresh();
			},
		});
	};

	cancelConfirm = (): void => {
		this.confirming = null;
	};
}

export const [getMachineDetail, setMachineDetail] =
	createContext<MachineDetail>();

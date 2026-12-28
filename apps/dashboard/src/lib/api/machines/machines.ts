/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	adminDeleteMachine,
	adminLiftMachinePause,
	adminListMachines,
	adminPauseMachine,
	adminUpdateMachineDraining,
	type ControlGpuCard,
	controlMachineGpuCard,
	deleteMachine,
	GpuCardAction,
	listMachines,
	type Machine,
	type MachineHostSettings,
	type MachineThresholds,
	revokeMachineIdentity,
	setMachineHostSettings,
	setMachineThresholds,
	updateMachineDraining,
	updateMachineScheduling,
} from '@snapflow/api-client';
import {
	adminListMachinesQueryKey,
	getMachineByIdOptions,
	getMachineByIdQueryKey,
	getMachineThresholdsOptions,
	getMachineThresholdsQueryKey,
	getMachineTrustOptions,
	getMachineTrustQueryKey,
	listHostMachinesQueryKey,
	listMachinesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { settleEach } from '#lib/api/client/settle-each.ts';

const GPU_CARD_ACTION_SUCCESS: Readonly<Record<GpuCardAction, string>> = {
	[GpuCardAction.Rent]: 'The GPU takes new work',
	[GpuCardAction.Finish]: 'The GPU takes no new work',
	[GpuCardAction.StopNow]: 'The work on the GPU is stopping',
};

interface MachineDrainingChange {
	draining: boolean;
	machine: Machine;
}

export interface StaffPauseInput {
	machine: Machine;
	reason: string;
}

interface MachineLifecycleOperations {
	deleteMachine: (machine: Machine) => Promise<unknown>;
	listQueryKey: QueryKey;
	setDraining: (machine: Machine, draining: boolean) => Promise<unknown>;
}

export const organizationMachineOperations: MachineLifecycleOperations = {
	deleteMachine: (machine) => deleteMachine({ path: { id: machine.id } }),
	listQueryKey: listMachinesQueryKey(),
	setDraining: (machine, draining) =>
		updateMachineDraining({ path: { id: machine.id }, body: { draining } }),
};

export const adminMachineOperations: MachineLifecycleOperations = {
	deleteMachine: (machine) => adminDeleteMachine({ path: { id: machine.id } }),
	listQueryKey: adminListMachinesQueryKey(),
	setDraining: (machine, draining) =>
		adminUpdateMachineDraining({
			path: { id: machine.id },
			body: { draining },
		}),
};

export function machineQueryOptions(machineId: string) {
	return getMachineByIdOptions({ path: { id: machineId } });
}

export function machineTrustQueryOptions(machineId: string) {
	return queryOptions({
		...getMachineTrustOptions({ path: { machineId } }),
		retry: false,
	});
}

export function allMachinesQueryOptions() {
	return allPagesOptions(
		listMachinesQueryKey(),
		async (cursor, signal) =>
			(await listMachines({ query: { cursor }, signal })).data
	);
}

export function enrolledMachinesQueryOptions(enrollmentKeyId: string) {
	const query = { enrollmentKeyId };
	return allPagesOptions(
		listMachinesQueryKey({ query }),
		async (cursor, signal) =>
			(await listMachines({ query: { ...query, cursor }, signal })).data
	);
}

export function setMachineHostSettingsMutationOptions(machineId: string) {
	return mutationOptions({
		mutationFn: async (settings: MachineHostSettings) =>
			(
				await setMachineHostSettings({
					path: { id: machineId },
					body: settings,
				})
			).data,
		meta: {
			invalidates: [
				getMachineByIdQueryKey({ path: { id: machineId } }),
				listMachinesQueryKey(),
			],
			success: 'Machine settings saved',
			failure: 'Failed to save the machine settings',
		},
	});
}

export function controlMachineGpuCardMutationOptions(machineId: string) {
	return appMutationOptions({
		mutationFn: (change: ControlGpuCard) =>
			controlMachineGpuCard({ path: { id: machineId }, body: change }),
		meta: {
			invalidates: [
				getMachineByIdQueryKey({ path: { id: machineId } }),
				listMachinesQueryKey(),
			],
			success: (_result, { action }) => GPU_CARD_ACTION_SUCCESS[action],
			failure: 'Failed to change the GPU',
		},
	});
}

export function machineThresholdsQueryOptions(machineId: string) {
	return getMachineThresholdsOptions({ path: { machineId } });
}

export function setMachineThresholdsMutationOptions(machineId: string) {
	return mutationOptions({
		mutationFn: async (thresholds: MachineThresholds) =>
			(
				await setMachineThresholds({
					path: { machineId },
					body: thresholds,
				})
			).data,
		onSuccess: (thresholds, _variables, _result, context) => {
			context.client.setQueryData(
				getMachineThresholdsQueryKey({ path: { machineId } }),
				thresholds
			);
		},
		meta: {
			success: 'Usage alerts saved',
			failure: 'Failed to save the usage alerts',
		},
	});
}

export function adminAllMachinesQueryOptions() {
	return allPagesOptions(
		adminListMachinesQueryKey(),
		async (cursor, signal) =>
			(await adminListMachines({ query: { cursor }, signal })).data
	);
}

export function pauseMachineByStaffMutationOptions() {
	return mutationOptions({
		mutationFn: ({ machine, reason }: StaffPauseInput) =>
			adminPauseMachine({ path: { id: machine.id }, body: { reason } }),
		meta: {
			invalidates: [adminListMachinesQueryKey()],
			success: 'Machine paused',
			failure: 'Failed to pause the machine',
		},
	});
}

export function liftMachinePauseMutationOptions() {
	return mutationOptions({
		mutationFn: (machine: Machine) =>
			adminLiftMachinePause({ path: { id: machine.id } }),
		meta: {
			invalidates: [adminListMachinesQueryKey()],
			success: 'Pause lifted',
			failure: 'Failed to lift the pause',
		},
	});
}

export function toggleMachineSchedulingMutationOptions() {
	return appMutationOptions({
		mutationFn: (machine: Machine) =>
			updateMachineScheduling({
				path: { id: machine.id },
				body: { unschedulable: !machine.unschedulable },
			}),
		meta: {
			invalidates: [listMachinesQueryKey(), listHostMachinesQueryKey()],
			success: (_result, machine) =>
				machine.unschedulable ? 'Machine resumed' : 'Machine paused',
			failure: 'Failed to pause or resume the machine',
		},
	});
}

export function updateMachineDrainingMutationOptions(
	operations: MachineLifecycleOperations
) {
	return mutationOptions({
		mutationFn: async ({ draining, machine }: MachineDrainingChange) => {
			await operations.setDraining(machine, draining);
			return draining;
		},
		meta: {
			invalidates: [operations.listQueryKey, listHostMachinesQueryKey()],
			failure: 'Failed to update machine drain mode',
		},
	});
}

export function deleteMachineMutationOptions(
	operations: MachineLifecycleOperations
) {
	return mutationOptions({
		mutationFn: (machine: Machine) => operations.deleteMachine(machine),
		meta: {
			invalidates: [operations.listQueryKey],
			success: 'Machine deleted',
			failure: 'Failed to delete machine',
		},
	});
}

export function bulkDeleteMachinesMutationOptions(
	operations: MachineLifecycleOperations
) {
	return mutationOptions({
		mutationFn: (machines: readonly Machine[]) =>
			settleEach(machines, (machine) => operations.deleteMachine(machine)),
		meta: { invalidates: [operations.listQueryKey] },
	});
}

export function revokeMachineIdentityMutationOptions() {
	return mutationOptions({
		mutationFn: async (machine: Machine) => {
			await revokeMachineIdentity({ path: { id: machine.id } });
			return machine;
		},
		onSuccess: (machine, _variables, _result, context) =>
			context.client.invalidateQueries({
				queryKey: getMachineTrustQueryKey({ path: { machineId: machine.id } }),
			}),
		meta: {
			invalidates: [listMachinesQueryKey()],
			success: 'Machine identity revoked',
			failure: 'Failed to revoke machine identity',
		},
	});
}

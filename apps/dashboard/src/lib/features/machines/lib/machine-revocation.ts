/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import {
	MachineRevocationState,
	type MachineRevocationStatus,
} from '@snapflow/api-client';
import type { NoticeTone } from '#lib/components/ui/notice.svelte';
import { pluralize } from '#lib/utils/text.ts';

export const MACHINE_REVOCATION_STATE_LABEL = {
	[MachineRevocationState.Evacuating]: 'Evacuating',
	[MachineRevocationState.Evacuated]: 'Evacuated',
	[MachineRevocationState.EraseOrdered]: 'Erase ordered',
	[MachineRevocationState.Erased]: 'Erased',
	[MachineRevocationState.Cancelled]: 'Cancelled',
} as const satisfies Record<MachineRevocationState, string>;

export const MACHINE_REVOCATION_BADGE_STATE = {
	[MachineRevocationState.Evacuating]: 'stopping',
	[MachineRevocationState.Evacuated]: 'under_review',
	[MachineRevocationState.EraseOrdered]: 'revoked',
	[MachineRevocationState.Erased]: 'erased',
	[MachineRevocationState.Cancelled]: 'cancelled',
} as const satisfies Record<MachineRevocationState, string>;

export const MACHINE_REVOCATION_STATE_INFO = {
	[MachineRevocationState.Evacuating]:
		'Workloads are moved off the machine and their volumes get a final backup.',
	[MachineRevocationState.Evacuated]:
		'No customer work is left on the machine. It stays held until the sanctions case is confirmed or cleared.',
	[MachineRevocationState.EraseOrdered]:
		'The machine was told to erase its workloads and volumes. The order stands while a sanctions case of the organization is confirmed and until the machine reports that it erased, also while the machine is offline or retired.',
	[MachineRevocationState.Erased]:
		'The machine reported that it erased its workloads and volumes. Its identity is retired.',
	[MachineRevocationState.Cancelled]:
		'The revocation was withdrawn. The machine went back to how the host had it.',
} as const satisfies Record<MachineRevocationState, string>;

export function eraseUnconfirmed(
	revocation: MachineRevocationStatus | null | undefined
): boolean {
	return revocation?.state === MachineRevocationState.EraseOrdered;
}

export function revocationRemaining(
	revocation: MachineRevocationStatus
): string {
	return `${pluralize(revocation.remainingWorkloads, 'customer workload')} and ${pluralize(revocation.remainingVolumes, 'customer volume')} left`;
}

export interface HostRevocationNotice {
	tone: NoticeTone;
	title: string;
	description: string;
}

const HOST_HELD_TITLE = 'Snapflow holds this machine for a legal check';
const HOST_RESTORE =
	'If the check clears, the machine goes back to how you had it.';

export function hostRevocationNotice(
	revocation: MachineRevocationStatus | null | undefined
): HostRevocationNotice | null {
	switch (revocation?.state) {
		case MachineRevocationState.Evacuating:
			return {
				tone: 'warning',
				title: HOST_HELD_TITLE,
				description: `It takes no new work. Customer workloads are being moved off and their data backed up: ${revocationRemaining(revocation)}. Keep the machine online so customer data can be saved. ${HOST_RESTORE}`,
			};
		case MachineRevocationState.Evacuated:
			return {
				tone: 'warning',
				title: HOST_HELD_TITLE,
				description: `It takes no new work and no customer workloads are left on it. ${HOST_RESTORE}`,
			};
		case MachineRevocationState.EraseOrdered:
			return {
				tone: 'error',
				title: 'Snapflow has ordered this machine to erase itself',
				description:
					'The legal check was confirmed. The machine deletes every workload and volume it holds the next time it is connected, then removes itself from Snapflow. The order is withdrawn only if the legal check is cleared before the machine has erased; what is erased cannot be recovered. The machine cannot be enrolled again under this name before it has erased.',
			};
		default:
			return null;
	}
}

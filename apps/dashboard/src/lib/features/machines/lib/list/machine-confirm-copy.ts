/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { pluralize } from '#lib/utils/text.ts';

export function drainMachineCopy(machine: Machine): ConfirmCopy {
	return {
		title: 'Decommission machine',
		text: [
			{ text: machine.name, bold: true },
			' stops being offered to renters and takes no new work, and its listing settings are kept. Its sandboxes are stopped and archived to Snapflow storage, and their owners can restore them on other machines. Services move to another machine with their data; services pinned to this machine stop and their owners are told. Volumes stored on it get a final backup first, so keep it online until decommissioning finishes. ',
			{
				text: 'Once it is empty and its volumes are backed up, its identity is revoked and it must be enrolled again before it can reconnect.',
				error: true,
			},
		],
		confirmLabel: 'Decommission',
	};
}

export function revokeMachineCopy(machine: Machine): ConfirmCopy {
	return {
		title: 'Revoke identity',
		text: [
			'This disconnects ',
			{ text: machine.name, bold: true },
			' at once and stops every workload on it. ',
			{
				text: 'To use the machine again, create a new install command on the Add machine page and run it on the machine. If the machine had rentals, the command works once they are settled, usually within the hour.',
				error: true,
			},
		],
		confirmLabel: 'Revoke identity',
	};
}

export function deleteMachineCopy(machine: Machine): ConfirmCopy {
	return {
		title: 'Delete machine',
		text: [
			'Are you sure you want to delete ',
			{ text: machine.name, bold: true },
			'? ',
			{ text: 'The machine is removed permanently.', error: true },
		],
		confirmLabel: 'Delete machine',
	};
}

export function deleteMachinesCopy(machines: readonly Machine[]): ConfirmCopy {
	const count = pluralize(machines.length, 'machine');
	return {
		title: `Delete ${count}`,
		text: [
			'Are you sure you want to delete ',
			{ text: count, bold: true },
			'? ',
			{ text: 'The machines are removed permanently.', error: true },
		],
		confirmLabel: `Delete ${count}`,
	};
}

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
	MachineRevocationState,
	MachineState,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import {
	adminFilterField,
	adminSearchField,
	adminSearchHref,
	adminSortFields,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { MACHINE_REVOCATION_STATE_LABEL } from '#lib/features/machines/lib/machine-revocation.ts';
import { Path } from '#lib/routing/paths.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { titleCase } from '#lib/utils/text.ts';

export const MACHINE_SORT_OPTIONS = [
	{ id: 'name', label: 'Name' },
	{ id: 'location', label: 'Location' },
	{ id: 'checked', label: 'Last checked' },
] as const;

export const MACHINE_SCHEDULING_LABELS = {
	available: 'Available',
	paused: 'Paused',
} as const;

export const MACHINE_STATE_OPTIONS = Object.values(MachineState).map(
	(state) => ({
		label: titleCase(state),
		value: state,
	})
);

export const NO_MACHINE_REVOCATION = 'none';

export type MachineRevocationFilter =
	| MachineRevocationState
	| typeof NO_MACHINE_REVOCATION;

export const MACHINE_REVOCATION_OPTIONS: readonly {
	label: string;
	value: MachineRevocationFilter;
}[] = [
	...Object.values(MachineRevocationState).map((state) => ({
		label: MACHINE_REVOCATION_STATE_LABEL[state],
		value: state,
	})),
	{ label: 'None', value: NO_MACHINE_REVOCATION },
];

export function machineRevocationFilter(
	machine: Pick<MachineFull, 'revocation'>
): MachineRevocationFilter {
	return machine.revocation?.state ?? NO_MACHINE_REVOCATION;
}

export function organizationMachinesHref(organizationId: string): string {
	return adminSearchHref(Path.ADMIN_MACHINES, organizationId);
}

export const MACHINE_FILTER_KEYS = [
	'state',
	'location',
	'scheduling',
	'revocation',
] as const;

export const NEVER_CHECKED = 'Never';

export const machinesSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['name', 'location', 'checked']),
	state: searchParamArray(z.enum(MachineState)).catch([]),
	location: searchParamArray(z.string()).catch([]),
	scheduling: adminFilterField(['available', 'paused']),
	revocation: searchParamArray(
		z.enum([...Object.values(MachineRevocationState), NO_MACHINE_REVOCATION])
	).catch([]),
});

export function decommissionMachineCopy(machine: Machine): ConfirmCopy {
	return {
		title: 'Start decommissioning',
		text: [
			'Decommissioning ',
			{ text: machine.name, bold: true },
			' stops new workloads and migrates existing ones. ',
			{
				text: 'When draining completes, its identity is revoked and it must be enrolled again before it can reconnect.',
				error: true,
			},
		],
		confirmLabel: 'Decommission',
	};
}

export function deleteAdminMachineCopy(machine: Machine): ConfirmCopy {
	return {
		title: 'Delete machine',
		text: [
			'Are you sure you want to delete ',
			{ text: machine.name, bold: true },
			'? ',
			{ text: 'The machine is permanently removed.', error: true },
		],
		confirmLabel: 'Delete machine',
	};
}

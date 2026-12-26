/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '@snapflow/api-client';

export const REMOVED_MACHINE_LABEL = 'Removed machine';

export function machineNameLookup(
	machines: readonly Pick<Machine, 'id' | 'name'>[] | undefined
): (machineId: string | null) => string {
	if (machines === undefined) {
		return (machineId) => machineId ?? REMOVED_MACHINE_LABEL;
	}
	const names = new Map(machines.map((machine) => [machine.id, machine.name]));
	return (machineId) =>
		(machineId ? names.get(machineId) : undefined) ?? REMOVED_MACHINE_LABEL;
}

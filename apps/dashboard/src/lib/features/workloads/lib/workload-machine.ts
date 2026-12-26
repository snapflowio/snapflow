/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineFull } from '@snapflow/api-client';

const MARKETPLACE_MACHINE_LABEL = 'Marketplace';
export const NOT_PLACED_LABEL = 'Not placed yet';

export function workloadMachineLabel(
	machineId: string | null,
	machine: MachineFull | null
): string {
	if (machine) return machine.name;
	return machineId ? MARKETPLACE_MACHINE_LABEL : NOT_PLACED_LABEL;
}

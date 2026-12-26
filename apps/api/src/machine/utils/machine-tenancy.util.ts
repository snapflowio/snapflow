/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '../entities/machine.entity';

type TenancyMachine = Pick<Machine, 'runtimeCapabilities'>;

export const HYPERVISOR_AVAILABLE_SQL = `machine."runtimeCapabilities"->>'hypervisorAvailable' = 'true'`;

export function hypervisorAvailable(machine: TenancyMachine): boolean {
	return machine.runtimeCapabilities?.hypervisorAvailable === true;
}

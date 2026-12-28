/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Machine, MachineState } from '@snapflow/api-client';
import { machineOnline } from '#lib/features/machines/lib/detail/machine-attention.ts';

export interface MachineFleet {
	total: number;
	online: number;
	offline: number;
	draining: number;
	runningWorkloads: number;
}

export function machineFleet(machines: readonly Machine[]): MachineFleet {
	const fleet = machines.filter(
		(machine) => machine.state !== MachineState.Decommissioned
	);
	const online = fleet.filter(machineOnline).length;
	return {
		total: fleet.length,
		online,
		offline: fleet.length - online,
		draining: fleet.filter((machine) => machine.draining).length,
		runningWorkloads: fleet.reduce(
			(sum, machine) => sum + (machine.currentStartedWorkloads ?? 0),
			0
		),
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ResourceShape } from '../../../common/values/resource-shape.value';
import type { Workload } from '../../../workload/entities/workload.entity';

type ResourceFields = Pick<
	Workload,
	'cpu' | 'cpuClass' | 'mem' | 'disk' | 'gpu'
>;

export type DesiredStateFields = ResourceFields &
	Pick<Workload, 'machineId' | 'specGeneration' | 'runtimeLifecycle'>;

export function resourcesChanged(
	previous: ResourceFields,
	current: ResourceFields
): boolean {
	return (
		previous.cpuClass !== current.cpuClass ||
		!ResourceShape.fromSandbox(previous).equals(
			ResourceShape.fromSandbox(current)
		)
	);
}

function listingMachineId(sandbox: DesiredStateFields): string | null {
	return sandbox.runtimeLifecycle === null ? null : sandbox.machineId;
}

export function desiredStateMachineIds(
	previous: DesiredStateFields | null,
	current: DesiredStateFields
): string[] {
	const previousMachineId = previous ? listingMachineId(previous) : null;
	const currentMachineId = listingMachineId(current);
	if (previousMachineId === null && currentMachineId === null) return [];
	const changed =
		previous === null ||
		previousMachineId !== currentMachineId ||
		previous.specGeneration !== current.specGeneration ||
		resourcesChanged(previous, current);
	if (!changed) return [];
	return [
		...new Set(
			[previousMachineId, currentMachineId].filter(
				(machineId): machineId is string => machineId !== null
			)
		),
	];
}

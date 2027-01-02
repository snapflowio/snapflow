/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PlacedMachineRuntimeDto } from '../dto/placed-machine-runtime.dto';
import type { Machine } from '../entities/machine.entity';
import { MachineHypervisorKind } from '../enums/machine-hypervisor-kind.enum';

type TenancyMachine = Pick<Machine, 'runtimeCapabilities'>;

export const HYPERVISOR_AVAILABLE_SQL = `machine."runtimeCapabilities"->>'hypervisorAvailable' = 'true'`;

export function reportedContainerIsolationSql(machineAlias: string): string {
	return `(${machineAlias}."runtimeCapabilities"->>'hypervisorKind' = '${MachineHypervisorKind.GVISOR}')`;
}

export function containerIsolationSql(machineAlias: string): string {
	return `COALESCE(${reportedContainerIsolationSql(machineAlias)}, FALSE)`;
}

export function isolatesWithContainers(machine: TenancyMachine): boolean {
	return (
		machine.runtimeCapabilities?.hypervisorKind === MachineHypervisorKind.GVISOR
	);
}

export function placedMachineRuntime({
	runtimeCapabilities,
}: TenancyMachine): PlacedMachineRuntimeDto | null {
	return (
		runtimeCapabilities && {
			containerIsolation: isolatesWithContainers({ runtimeCapabilities }),
			features: runtimeCapabilities.features,
		}
	);
}

export function hypervisorAvailable(machine: TenancyMachine): boolean {
	return machine.runtimeCapabilities?.hypervisorAvailable === true;
}

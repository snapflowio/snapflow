/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	workloadGateSql,
	workloadsExcept,
} from '../../marketplace/queries/machine-eligibility.query';
import { BenchmarkState } from '../../verification/enums/benchmark-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { MACHINE_QUALIFICATION_CANARY_SHAPE } from '../constants/machine-qualification.constants';
import { CpuClass } from '../enums/cpu-class.enum';

export async function canaryDisplaced(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const room = workloadGateSql(
		{
			shape: MACHINE_QUALIFICATION_CANARY_SHAPE,
			cpuClass: CpuClass.DEDICATED,
			customerOrganizationId: null,
			interruptible: false,
		},
		workloadsExcept([])
	);
	const [row] = await manager.execute<{ displaced: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM machine
			WHERE machine.id = ?
				AND (
					EXISTS (SELECT 1 FROM machine_benchmark benchmark
						WHERE benchmark."machineId" = machine.id
							AND benchmark.state = ?
							AND benchmark."challengeExpiresAt" > transaction_timestamp())
					OR (
						EXISTS (SELECT 1 FROM workload running
							WHERE running."machineId" = machine.id AND running.state = ?)
						AND NOT ${room.sql}
					)
				)
		) AS displaced`,
		[machineId, BenchmarkState.PENDING, WorkloadState.STARTED, ...room.bindings]
	);
	return row?.displaced === true;
}

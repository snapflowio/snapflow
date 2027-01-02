/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineBenchmark } from '../entities/machine-benchmark.entity';
import { BenchmarkState } from '../enums/benchmark-state.enum';

export async function benchmarkRunning(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const running = await manager.count(MachineBenchmark, {
		machineId,
		state: BenchmarkState.PENDING,
	});
	return running > 0;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Machine } from '../../machine/entities/machine.entity';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { ListingVisibility } from '../../marketplace/enums/listing-visibility.enum';
import { MachineBenchmark } from '../entities/machine-benchmark.entity';
import { MachineSpotCheck } from '../entities/machine-spot-check.entity';
import { BenchmarkState } from '../enums/benchmark-state.enum';
import { SpotCheckState } from '../enums/spot-check-state.enum';
import { hardwareMeasured } from './verification.query';

export async function renewableBenchmark(
	manager: EntityManager,
	machine: Machine
): Promise<MachineBenchmark | null> {
	if (!hardwareMeasured(machine)) return null;
	const verdict = await manager.findOne(
		MachineBenchmark,
		{
			machineId: machine.id,
			state: { $in: [BenchmarkState.PASSED, BenchmarkState.FAILED] },
		},
		{ orderBy: { issuedAt: 'DESC' } }
	);
	if (
		verdict?.state !== BenchmarkState.PASSED ||
		verdict.id !== machine.latestBenchmarkId ||
		(await listedSpotCheckFailed(manager, machine.id))
	) {
		return null;
	}
	return verdict;
}

async function listedSpotCheckFailed(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const listed = await manager.count(MachineListing, {
		machineId,
		visibility: ListingVisibility.PUBLIC,
	});
	if (listed === 0) return false;
	const lastSpotCheck = await manager.findOne(
		MachineSpotCheck,
		{
			machineId,
			state: { $in: [SpotCheckState.PASSED, SpotCheckState.FAILED] },
		},
		{ orderBy: { completedAt: 'DESC' } }
	);
	return lastSpotCheck?.state === SpotCheckState.FAILED;
}

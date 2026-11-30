/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { ListingState } from '../enums/listing-state.enum';
import { ListingVisibility } from '../enums/listing-visibility.enum';
import { MachineCategory } from '../enums/machine-category.enum';
import type { MachinePriceClassFacts } from '../types/machine.types';
import {
	MACHINE_LOAD_BINDINGS,
	MACHINE_LOAD_SQL,
} from './machine-eligibility.query';

interface PriceClassFillSql {
	load: string;
	loadBindings: readonly unknown[];
	allocated: string;
	capacity: string;
	classFilter: string;
	bindings: unknown[];
}

function priceClassFillSql(
	category: MachineCategory,
	gpuType: MachinePriceClassFacts['gpuType']
): PriceClassFillSql {
	if (category === MachineCategory.GPU) {
		return {
			load: `CROSS JOIN LATERAL (${MACHINE_LOAD_SQL}) load`,
			loadBindings: MACHINE_LOAD_BINDINGS,
			allocated: 'load.gpu::float8',
			capacity: 'machine."gpuCount"::float8',
			classFilter: 'machine.category = ? AND machine."gpuType" = ?',
			bindings: [category, gpuType],
		};
	}
	return {
		load: '',
		loadBindings: [],
		allocated: 'machine."currentAllocatedCpu"',
		capacity: 'machine.cpu',
		classFilter: 'machine.category = ?',
		bindings: [category],
	};
}

export async function priceClassFillBasisPoints(
	manager: EntityManager,
	category: MachineCategory,
	gpuType: MachinePriceClassFacts['gpuType']
): Promise<number> {
	const fill = priceClassFillSql(category, gpuType);
	const [row] = await manager.execute<{ fillBasisPoints: number | null }[]>(
		`SELECT floor(? * sum(${fill.allocated}) / nullif(sum(${fill.capacity}), 0))::integer AS "fillBasisPoints"
		 FROM machine
		 JOIN machine_listing listing ON listing."machineId" = machine.id
		 ${fill.load}
		 WHERE listing.state = ? AND listing.visibility = ? AND ${fill.classFilter}`,
		[
			BASIS_POINTS_SCALE,
			...fill.loadBindings,
			ListingState.LISTED,
			ListingVisibility.PUBLIC,
			...fill.bindings,
		]
	);
	return row?.fillBasisPoints ?? 0;
}

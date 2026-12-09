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
	CAPACITY_CPU_SQL,
	MACHINE_LOAD_BINDINGS,
	MACHINE_LOAD_SQL,
} from './machine-eligibility.query';

interface PriceClassFillSql {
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
			allocated: 'load.gpu::float8',
			capacity: 'machine."gpuCount"::float8',
			classFilter: 'machine.category = ? AND machine."gpuType" = ?',
			bindings: [category, gpuType],
		};
	}
	return {
		allocated: 'load.cpu::float8',
		capacity: `${CAPACITY_CPU_SQL}::float8`,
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
		`SELECT LEAST(?, GREATEST(0, floor(? * sum(${fill.allocated}) / nullif(sum(${fill.capacity}), 0))))::integer AS "fillBasisPoints"
		 FROM machine
		 JOIN machine_listing listing ON listing."machineId" = machine.id
		 CROSS JOIN LATERAL (${MACHINE_LOAD_SQL}) load
		 WHERE listing.state = ? AND listing.visibility = ? AND ${fill.classFilter}`,
		[
			BASIS_POINTS_SCALE,
			BASIS_POINTS_SCALE,
			...MACHINE_LOAD_BINDINGS,
			ListingState.LISTED,
			ListingVisibility.PUBLIC,
			...fill.bindings,
		]
	);
	return row?.fillBasisPoints ?? 0;
}

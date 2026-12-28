/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	decimalScale,
	fixed,
	parseFixed,
} from '../../common/utils/fixed-point.util';
import type { ResourceShapeFields } from '../../common/values/resource-shape.value';
import type { UsageQuantities } from '../../marketplace/types/pricing.types';
import { USAGE_RESOURCE_SCALE } from '../constants/usage-accounting.constants';
import { UsageMode } from '../constants/usage-lifecycle.constants';
import type { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';

export interface AllocationUnits {
	cpu: bigint;
	memoryGiB: bigint;
	diskGiB: bigint;
	gpu: bigint;
}

type PeriodAllocationFields = Pick<
	WorkloadUsagePeriod,
	'cpu' | 'mem' | 'disk' | 'gpu'
>;

type AllocationColumns = Record<keyof AllocationUnits, string>;

type UsageQuantityColumns = Record<keyof UsageQuantities, string>;

const RUNNING_UNIT = decimalScale(USAGE_RESOURCE_SCALE);

export function allocationUnits(value: number, name: string): bigint {
	if (!Number.isFinite(value) || value < 0) {
		throw new Error(`${name} allocation must be a nonnegative finite number`);
	}
	return parseFixed(
		value.toFixed(USAGE_RESOURCE_SCALE),
		USAGE_RESOURCE_SCALE,
		name
	);
}

export function shapeUnits(shape: ResourceShapeFields): AllocationUnits {
	return {
		cpu: allocationUnits(shape.cpu, 'CPU'),
		memoryGiB: allocationUnits(shape.memoryGiB, 'memory'),
		diskGiB: allocationUnits(shape.diskGiB, 'disk'),
		gpu: allocationUnits(shape.gpu, 'GPU'),
	};
}

export function periodAllocation(
	period: PeriodAllocationFields
): AllocationUnits {
	return shapeUnits({
		cpu: period.cpu,
		memoryGiB: period.mem,
		diskGiB: period.disk,
		gpu: period.gpu,
	});
}

export function parseAllocation(columns: AllocationColumns): AllocationUnits {
	return {
		cpu: parseFixed(columns.cpu, USAGE_RESOURCE_SCALE, 'CPU'),
		memoryGiB: parseFixed(columns.memoryGiB, USAGE_RESOURCE_SCALE, 'memory'),
		diskGiB: parseFixed(columns.diskGiB, USAGE_RESOURCE_SCALE, 'disk'),
		gpu: parseFixed(columns.gpu, USAGE_RESOURCE_SCALE, 'GPU'),
	};
}

export function allocationColumns(units: AllocationUnits): AllocationColumns {
	return {
		cpu: fixed(units.cpu, USAGE_RESOURCE_SCALE),
		memoryGiB: fixed(units.memoryGiB, USAGE_RESOURCE_SCALE),
		diskGiB: fixed(units.diskGiB, USAGE_RESOURCE_SCALE),
		gpu: fixed(units.gpu, USAGE_RESOURCE_SCALE),
	};
}

export function quantitiesFor(
	units: AllocationUnits,
	runningMillis: bigint,
	stoppedMillis: bigint
): UsageQuantities {
	if (runningMillis < 0n || stoppedMillis < 0n) {
		throw new Error('Usage durations must be nonnegative');
	}
	return {
		runningMillis: RUNNING_UNIT * runningMillis,
		vcpuMillis: units.cpu * runningMillis,
		memoryGibMillis: units.memoryGiB * runningMillis,
		gpuMillis: units.gpu * runningMillis,
		runningDiskGibMillis: units.diskGiB * runningMillis,
		stoppedDiskGibMillis: units.diskGiB * stoppedMillis,
	};
}

export function intendedQuantities(
	units: AllocationUnits,
	mode: UsageMode,
	durationMillis: bigint
): UsageQuantities {
	return mode === UsageMode.FULL
		? quantitiesFor(units, durationMillis, 0n)
		: quantitiesFor(units, 0n, durationMillis);
}

export function attestedQuantities(
	units: AllocationUnits,
	computeMillis: bigint,
	storageMillis: bigint
): UsageQuantities {
	return quantitiesFor(
		units,
		computeMillis,
		storageMillis > computeMillis ? storageMillis - computeMillis : 0n
	);
}

export function quantityColumns(
	quantities: UsageQuantities
): UsageQuantityColumns {
	return {
		runningMillis: fixed(quantities.runningMillis, USAGE_RESOURCE_SCALE),
		vcpuMillis: fixed(quantities.vcpuMillis, USAGE_RESOURCE_SCALE),
		memoryGibMillis: fixed(quantities.memoryGibMillis, USAGE_RESOURCE_SCALE),
		gpuMillis: fixed(quantities.gpuMillis, USAGE_RESOURCE_SCALE),
		runningDiskGibMillis: fixed(
			quantities.runningDiskGibMillis,
			USAGE_RESOURCE_SCALE
		),
		stoppedDiskGibMillis: fixed(
			quantities.stoppedDiskGibMillis,
			USAGE_RESOURCE_SCALE
		),
	};
}

export function parseQuantityColumns(
	columns: UsageQuantityColumns
): UsageQuantities {
	const parse = (value: string, name: string) =>
		parseFixed(value, USAGE_RESOURCE_SCALE, name);
	return {
		runningMillis: parse(columns.runningMillis, 'running milliseconds'),
		vcpuMillis: parse(columns.vcpuMillis, 'vCPU milliseconds'),
		memoryGibMillis: parse(columns.memoryGibMillis, 'memory milliseconds'),
		gpuMillis: parse(columns.gpuMillis, 'GPU milliseconds'),
		runningDiskGibMillis: parse(
			columns.runningDiskGibMillis,
			'running disk milliseconds'
		),
		stoppedDiskGibMillis: parse(
			columns.stoppedDiskGibMillis,
			'stopped disk milliseconds'
		),
	};
}

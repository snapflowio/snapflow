/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CpuClass,
	type GetListingData,
	type GpuConnection,
	type GpuType,
	type ListListingsData,
	MachineBrowseSort,
	type MachineCategory,
	type MachineTier,
} from '@snapflow/api-client';
import {
	MACHINE_BROWSE_SEARCH_MAX_LENGTH,
	MINIMUM_SHAPE_GPU,
	MINIMUM_SHAPE_RESOURCE,
} from '@snapflow/schemas/marketplace/constants/machine-browse.constants';
import type { ResourceSortOption } from '#lib/components/resource/resource-options.ts';
import type { ResourceSortDirection } from '#lib/components/resource/table/resource-table-sort.ts';
import {
	isInterruptible,
	type RentalType,
} from '#lib/features/workloads/lib/gpu.ts';
import {
	parsePercentBasisPoints,
	parseWholeNumber,
} from '#lib/utils/format.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';

const DEFAULT_SHAPE_VCPU = 2;
const DEFAULT_SHAPE_MEMORY_GIB = 4;
const DEFAULT_SHAPE_DISK_GIB = 20;
const DEFAULT_SHAPE_GPU = 0;

export const NO_GPU = String(DEFAULT_SHAPE_GPU);
export const FIRST_GPU = '1';

export type MachineListQuery = NonNullable<ListListingsData['query']>;
export type MachineShapeQuery = NonNullable<GetListingData['query']>;

export interface MachineShapeInput {
	cpu: string;
	cpuClass: CpuClass;
	diskGiB: string;
	gpu: string;
	gpuType: GpuType[];
	memoryGiB: string;
	rentalType: RentalType | null;
}

export const DEFAULT_MACHINE_SHAPE: MachineShapeInput = {
	cpu: String(DEFAULT_SHAPE_VCPU),
	cpuClass: CpuClass.Dedicated,
	diskGiB: String(DEFAULT_SHAPE_DISK_GIB),
	gpu: NO_GPU,
	gpuType: [],
	memoryGiB: String(DEFAULT_SHAPE_MEMORY_GIB),
	rentalType: null,
};

function wholeNumber(value: string, minimum: number): number | undefined {
	return parseWholeNumber(value, minimum) ?? undefined;
}

export function machineShapeQuery(shape: MachineShapeInput): MachineShapeQuery {
	return {
		cpu: wholeNumber(shape.cpu, MINIMUM_SHAPE_RESOURCE),
		cpuClass: shape.cpuClass,
		memoryGiB: wholeNumber(shape.memoryGiB, MINIMUM_SHAPE_RESOURCE),
		diskGiB: wholeNumber(shape.diskGiB, MINIMUM_SHAPE_RESOURCE),
		gpu: wholeNumber(shape.gpu, MINIMUM_SHAPE_GPU),
		interruptible: shape.rentalType
			? String(isInterruptible(shape.rentalType))
			: undefined,
	};
}

export function wantsGpu(shape: MachineShapeInput): boolean {
	return (
		(wholeNumber(shape.gpu, MINIMUM_SHAPE_GPU) ?? MINIMUM_SHAPE_GPU) >
		MINIMUM_SHAPE_GPU
	);
}

export function minimumGpuMemoryQuery(
	shape: MachineShapeInput,
	minimumGpuMemoryGiB: string
): number | undefined {
	return wantsGpu(shape)
		? wholeNumber(minimumGpuMemoryGiB, MINIMUM_SHAPE_RESOURCE)
		: undefined;
}

function machineShapeListQuery(
	shape: MachineShapeInput
): Pick<
	MachineListQuery,
	| 'cpu'
	| 'cpuClass'
	| 'diskGiB'
	| 'gpu'
	| 'gpuType'
	| 'interruptible'
	| 'memoryGiB'
> {
	return {
		...machineShapeQuery(shape),
		gpuType:
			wantsGpu(shape) && shape.gpuType.length > 0 ? shape.gpuType : undefined,
	};
}

export interface MachineFilters {
	category: MachineCategory | null;
	gpuConnection: GpuConnection | null;
	includeUnavailable: boolean;
	maxHourlyPriceUsd: string;
	minimumReliabilityPercent: string;
	minimumGpuMemoryGiB: string;
	minimumTier: MachineTier | null;
	persistentVolumes: boolean;
	virtualMachinesOnly: boolean;
	locations: string[];
}

export const DEFAULT_MACHINE_SORT = MachineBrowseSort.Value;

export const MACHINE_SORT_OPTIONS: readonly ResourceSortOption[] = [
	{ id: MachineBrowseSort.Value, label: 'Best value' },
	{ id: MachineBrowseSort.Price, label: 'Price' },
	{ id: MachineBrowseSort.Reliability, label: 'Reliability' },
	{ id: MachineBrowseSort.Performance, label: 'Performance' },
	{ id: MachineBrowseSort.Newest, label: 'Newest' },
	{ id: MachineBrowseSort.Nearest, label: 'Nearest' },
];

export const MACHINE_SORT_DIRECTIONS: Record<
	MachineBrowseSort,
	ResourceSortDirection
> = {
	[MachineBrowseSort.Value]: 'desc',
	[MachineBrowseSort.Price]: 'asc',
	[MachineBrowseSort.Reliability]: 'desc',
	[MachineBrowseSort.Performance]: 'desc',
	[MachineBrowseSort.Newest]: 'desc',
	[MachineBrowseSort.Nearest]: 'asc',
};

const SORT_VALUES = new Set<string>(Object.values(MachineBrowseSort));

export function isMachineBrowseSort(value: string): value is MachineBrowseSort {
	return SORT_VALUES.has(value);
}

export function reliabilityPercentToBasisPoints(
	value: string
): number | undefined {
	return parsePercentBasisPoints(value) ?? undefined;
}

interface MachineListQueryInput {
	filters: MachineFilters;
	limit: number;
	search: string;
	shape: MachineShapeInput;
	sort: MachineBrowseSort;
}

export function machineListQuery({
	filters,
	limit,
	search,
	shape,
	sort,
}: MachineListQueryInput): MachineListQuery {
	const text = search.trim().slice(0, MACHINE_BROWSE_SEARCH_MAX_LENGTH);
	return {
		...machineShapeListQuery(shape),
		search: text || undefined,
		minimumGpuMemoryGiB: minimumGpuMemoryQuery(
			shape,
			filters.minimumGpuMemoryGiB
		),
		category: filters.category ?? undefined,
		gpuConnection: wantsGpu(shape)
			? (filters.gpuConnection ?? undefined)
			: undefined,
		locations: filters.locations.length > 0 ? filters.locations : undefined,
		minimumTier: filters.minimumTier ?? undefined,
		maxHourlyPriceMicroUsd:
			usdInputToMicroUsd(filters.maxHourlyPriceUsd) ?? undefined,
		minimumReliabilityBasisPoints: reliabilityPercentToBasisPoints(
			filters.minimumReliabilityPercent
		),
		persistentVolumes: String(filters.persistentVolumes),
		containerIsolation: filters.virtualMachinesOnly ? String(false) : undefined,
		includeUnavailable: String(filters.includeUnavailable),
		sort,
		limit,
	};
}

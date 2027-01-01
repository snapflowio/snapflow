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
	GpuConnection,
	MachineBrowseSort,
	MachineCategory,
	MachineTier,
} from '@snapflow/api-client';
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import * as z from 'zod';
import { locationCodeLabel } from '#lib/features/locations/lib/location-format.ts';
import {
	isGpuType,
	RENTAL_TYPE_LABELS,
	RentalType,
} from '#lib/features/workloads/lib/gpu.ts';
import {
	type SearchParamsPatch,
	type SearchParamsValues,
	searchParamArray,
} from '#lib/routing/search-params.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';
import {
	GPU_CONNECTION_LABELS,
	MACHINE_CATEGORY_LABELS,
	MACHINE_TIER_LABELS,
} from './listing-format.ts';
import {
	DEFAULT_MACHINE_SHAPE,
	DEFAULT_MACHINE_SORT,
	type MachineFilters,
	type MachineShapeInput,
	type MachineShapeQuery,
	machineShapeQuery,
	minimumGpuMemoryQuery,
	reliabilityPercentToBasisPoints,
	wantsGpu,
} from './machine-filters.ts';

export const listingShapeSchema = z.object({
	cpu: z.string().catch(DEFAULT_MACHINE_SHAPE.cpu),
	cpuClass: z.enum(CpuClass).catch(DEFAULT_MACHINE_SHAPE.cpuClass),
	memoryGiB: z.string().catch(DEFAULT_MACHINE_SHAPE.memoryGiB),
	diskGiB: z.string().catch(DEFAULT_MACHINE_SHAPE.diskGiB),
	gpu: z.string().catch(DEFAULT_MACHINE_SHAPE.gpu),
	gpuType: searchParamArray(z.string().refine(isGpuType)).catch([]),
	rentalType: z
		.enum(RentalType)
		.nullable()
		.catch(DEFAULT_MACHINE_SHAPE.rentalType),
});

export const VIRTUAL_MACHINES_ONLY_LABEL = 'Virtual machines only';

export const machineBrowseSchema = listingShapeSchema.extend({
	search: z.string().catch(''),
	category: z.enum(MachineCategory).nullable().catch(null),
	gpuConnection: z.enum(GpuConnection).nullable().catch(null),
	locations: searchParamArray(z.string()).catch([]),
	minimumTier: z.enum(MachineTier).nullable().catch(null),
	minimumGpuMemoryGiB: z.string().catch(''),
	maxHourlyPriceUsd: z.string().catch(''),
	minimumReliabilityPercent: z.string().catch(''),
	persistentVolumes: z.stringbool().catch(false),
	virtualMachinesOnly: z.stringbool().catch(false),
	includeUnavailable: z.stringbool().catch(false),
	sort: z.enum(MachineBrowseSort).catch(DEFAULT_MACHINE_SORT),
});

export type MachineBrowseParams = SearchParamsValues<
	typeof machineBrowseSchema
>;

export type MachineBrowseKey = keyof MachineBrowseParams;

export const MACHINE_FILTER_KEYS = [
	'category',
	'locations',
	'minimumTier',
	'cpu',
	'cpuClass',
	'memoryGiB',
	'diskGiB',
	'gpu',
	'gpuType',
	'minimumGpuMemoryGiB',
	'gpuConnection',
	'rentalType',
	'maxHourlyPriceUsd',
	'minimumReliabilityPercent',
	'includeUnavailable',
	'persistentVolumes',
	'virtualMachinesOnly',
] as const satisfies readonly MachineBrowseKey[];

export type MachineBrowsePatch = SearchParamsPatch<typeof machineBrowseSchema>;

export function resetKeys(
	keys: readonly MachineBrowseKey[]
): MachineBrowsePatch {
	return Object.fromEntries(keys.map((key) => [key, undefined]));
}

export const WITHOUT_GPU = resetKeys([
	'gpu',
	'gpuType',
	'minimumGpuMemoryGiB',
	'gpuConnection',
]);

export function browseShape(
	params: Pick<MachineBrowseParams, keyof MachineShapeInput>
): MachineShapeInput {
	return {
		cpu: params.cpu,
		cpuClass: params.cpuClass,
		diskGiB: params.diskGiB,
		gpu: params.gpu,
		gpuType: params.gpuType,
		memoryGiB: params.memoryGiB,
		rentalType: params.rentalType,
	};
}

export function browseFilters(params: MachineBrowseParams): MachineFilters {
	return {
		category: params.category,
		gpuConnection: params.gpuConnection,
		includeUnavailable: params.includeUnavailable,
		maxHourlyPriceUsd: params.maxHourlyPriceUsd,
		minimumGpuMemoryGiB: params.minimumGpuMemoryGiB,
		minimumReliabilityPercent: params.minimumReliabilityPercent,
		minimumTier: params.minimumTier,
		persistentVolumes: params.persistentVolumes,
		virtualMachinesOnly: params.virtualMachinesOnly,
		locations: params.locations,
	};
}

export interface MachineFilterTag {
	label: string;
	keys: readonly MachineBrowseKey[];
}

function listLabel(prefix: string, labels: readonly string[]): string {
	const [first] = labels;
	return labels.length === 1 && first !== undefined
		? `${prefix}: ${first}`
		: `${prefix}: ${labels.length} selected`;
}

type TagCandidate = MachineFilterTag | null;

function machineTags(params: MachineBrowseParams): TagCandidate[] {
	return [
		params.category
			? {
					label: `Category: ${MACHINE_CATEGORY_LABELS[params.category]}`,
					keys: ['category'],
				}
			: null,
		params.locations.length > 0
			? {
					label: listLabel('Location', params.locations.map(locationCodeLabel)),
					keys: ['locations'],
				}
			: null,
		params.minimumTier
			? {
					label: `Tier: ${MACHINE_TIER_LABELS[params.minimumTier]} or better`,
					keys: ['minimumTier'],
				}
			: null,
	];
}

const DEFAULT_SHAPE_QUERY = machineShapeQuery(DEFAULT_MACHINE_SHAPE);

type ShapeKey = 'cpu' | 'memoryGiB' | 'diskGiB' | 'gpu';

function shapeTag(
	key: ShapeKey,
	query: MachineShapeQuery,
	label: (value: number) => string,
	keys: readonly MachineBrowseKey[] = [key]
): TagCandidate {
	const value = query[key];
	return value === undefined || value === DEFAULT_SHAPE_QUERY[key]
		? null
		: { label: label(value), keys };
}

function resourceTags(params: MachineBrowseParams): TagCandidate[] {
	const shape = browseShape(params);
	const query = machineShapeQuery(shape);
	const minimumGpuMemoryGiB = minimumGpuMemoryQuery(
		shape,
		params.minimumGpuMemoryGiB
	);
	return [
		shapeTag('cpu', query, (value) => `Min vCPU: ${value}`),
		params.cpuClass === CpuClass.Shared
			? { label: 'CPU type: Shared', keys: ['cpuClass'] }
			: null,
		shapeTag('memoryGiB', query, (value) => `Min memory: ${value} GiB`),
		shapeTag('diskGiB', query, (value) => `Min disk: ${value} GiB`),
		shapeTag('gpu', query, (value) => `Min GPUs: ${value}`, [
			'gpu',
			'gpuType',
			'minimumGpuMemoryGiB',
			'gpuConnection',
		]),
		wantsGpu(params) && params.gpuType.length > 0
			? {
					label: listLabel('GPU type', params.gpuType.map(gpuCardName)),
					keys: ['gpuType'],
				}
			: null,
		minimumGpuMemoryGiB === undefined
			? null
			: {
					label: `Min VRAM: ${minimumGpuMemoryGiB} GiB`,
					keys: ['minimumGpuMemoryGiB'],
				},
		wantsGpu(params) && params.gpuConnection
			? {
					label: GPU_CONNECTION_LABELS[params.gpuConnection],
					keys: ['gpuConnection'],
				}
			: null,
		params.rentalType
			? {
					label: RENTAL_TYPE_LABELS[params.rentalType],
					keys: ['rentalType'],
				}
			: null,
	];
}

function availabilityTag(params: MachineBrowseParams): TagCandidate {
	const labels = [
		params.includeUnavailable ? 'Include unavailable' : null,
		params.persistentVolumes ? 'Supports volumes' : null,
		params.virtualMachinesOnly ? VIRTUAL_MACHINES_ONLY_LABEL : null,
	].filter((label) => label !== null);
	return labels.length > 0
		? {
				label: listLabel('Availability', labels),
				keys: [
					'includeUnavailable',
					'persistentVolumes',
					'virtualMachinesOnly',
				],
			}
		: null;
}

function marketTags(params: MachineBrowseParams): TagCandidate[] {
	return [
		usdInputToMicroUsd(params.maxHourlyPriceUsd)
			? {
					label: `Max price: $${params.maxHourlyPriceUsd.trim()}/h`,
					keys: ['maxHourlyPriceUsd'],
				}
			: null,
		reliabilityPercentToBasisPoints(params.minimumReliabilityPercent) ===
		undefined
			? null
			: {
					label: `Min reliability: ${params.minimumReliabilityPercent.trim()}%`,
					keys: ['minimumReliabilityPercent'],
				},
		availabilityTag(params),
	];
}

export function machineFilterTags(
	params: MachineBrowseParams
): MachineFilterTag[] {
	return [
		...machineTags(params),
		...resourceTags(params),
		...marketTags(params),
	].filter((tag) => tag !== null);
}

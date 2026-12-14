/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	pageLimit,
	queryArray,
	queryBoolean,
	queryInteger,
} from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import {
	MACHINE_BROWSE_SEARCH_MAX_LENGTH,
	MINIMUM_SHAPE_GPU,
	MINIMUM_SHAPE_RESOURCE,
} from '@snapflow/schemas/marketplace/constants/machine-browse.constants';
import * as z from 'zod';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { locationCode } from '../../location/dto/fields/location-code.field';
import { gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import {
	DEFAULT_SANDBOX_CPU,
	DEFAULT_SANDBOX_DISK_GIB,
	DEFAULT_SANDBOX_GPU,
	DEFAULT_SANDBOX_MEMORY_GIB,
} from '../../sandbox/constants/sandbox.constants';
import { MACHINE_BROWSE_PAGE_LIMIT } from '../constants/marketplace.constants';
import {
	MachineBrowseSort,
	machineBrowseSortSchema,
} from '../enums/machine-browse-sort.enum';
import { machineCategorySchema } from '../enums/machine-category.enum';
import { machineTierSchema } from '../enums/machine-tier.enum';

const machineShapeQueryShape = {
	cpu: queryInteger().min(MINIMUM_SHAPE_RESOURCE).default(DEFAULT_SANDBOX_CPU),
	memoryGiB: queryInteger()
		.min(MINIMUM_SHAPE_RESOURCE)
		.default(DEFAULT_SANDBOX_MEMORY_GIB),
	diskGiB: queryInteger()
		.min(MINIMUM_SHAPE_RESOURCE)
		.default(DEFAULT_SANDBOX_DISK_GIB),
	gpu: queryInteger().min(MINIMUM_SHAPE_GPU).default(DEFAULT_SANDBOX_GPU),
};

export const machineShapeQuerySchema = z.strictObject(machineShapeQueryShape);

export type MachineShapeQueryDto = z.output<typeof machineShapeQuerySchema>;

export const listListingsQuerySchema = z.strictObject({
	...machineShapeQueryShape,
	gpuType: queryArray(gpuTypeSchema),
	minimumGpuMemoryGiB: queryInteger()
		.min(MINIMUM_SHAPE_RESOURCE)
		.optional()
		.meta({ description: 'Least memory of each GPU, in GiB' }),
	search: z
		.string()
		.trim()
		.nonempty()
		.max(MACHINE_BROWSE_SEARCH_MAX_LENGTH)
		.optional()
		.meta({
			description:
				'Text matched against the machine name, host, CPU model, GPU type and location',
		}),
	category: machineCategorySchema.optional(),
	locations: queryArray(locationCode).meta({
		description:
			'Continents (e.g. europe) or ISO 3166-1 alpha-2 countries (e.g. DE) to list machines in',
	}),
	minimumTier: machineTierSchema.optional(),
	maxHourlyPriceMicroUsd: decimalString
		.optional()
		.meta({ description: 'Highest all-in hourly price for the shape' }),
	minimumReliabilityBasisPoints: queryInteger()
		.nonnegative()
		.max(BASIS_POINTS_SCALE)
		.optional(),
	persistentVolumes: queryBoolean(),
	includeUnavailable: queryBoolean(),
	sort: machineBrowseSortSchema.default(MachineBrowseSort.VALUE).meta({
		description:
			'value ranks benchmarked performance per dollar, weighted by reliability',
	}),
	cursor: cursorPageQueryShape.cursor,
	limit: pageLimit({
		defaultLimit: MACHINE_BROWSE_PAGE_LIMIT.DEFAULT,
		maximumLimit: MACHINE_BROWSE_PAGE_LIMIT.MAXIMUM,
	}),
});

export type ListListingsQueryDto = z.output<typeof listListingsQuerySchema>;

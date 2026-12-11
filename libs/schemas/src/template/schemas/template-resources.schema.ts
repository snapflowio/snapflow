/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_NO_GPU,
} from '../constants/template.constants.js';
import { templateGpuModeSchema } from '../enums/template-gpu-mode.enum.js';
import { boundedPositiveInteger } from './template-fields.schema.js';

function resourceRange(maximum: number) {
	const amount = boundedPositiveInteger(maximum);
	return z
		.strictObject({ minimum: amount, recommended: amount })
		.refine((range) => range.minimum <= range.recommended, {
			error: 'The recommended amount must not be below the minimum',
			path: ['recommended'],
		});
}

export const templateGpuSchema = contract(
	'TemplateGpu',
	z.union([
		z.literal(TEMPLATE_NO_GPU),
		z.strictObject({
			mode: templateGpuModeSchema,
			minimumMemoryGiB: boundedPositiveInteger(TEMPLATE_LIMITS.gpuMemoryGiB),
		}),
	])
);

export const templateResourcesSchema = contract(
	'TemplateResources',
	z.strictObject({
		cpu: resourceRange(TEMPLATE_LIMITS.cpu),
		memoryGiB: resourceRange(TEMPLATE_LIMITS.memoryGiB),
		diskGiB: resourceRange(TEMPLATE_LIMITS.diskGiB),
		gpu: templateGpuSchema,
	})
);

export const templateResourceRequirementsSchema = contract(
	'TemplateResourceRequirements',
	z.strictObject({
		gpuMemoryGiB: boundedPositiveInteger(
			TEMPLATE_LIMITS.gpuMemoryGiB
		).optional(),
		memoryGiB: boundedPositiveInteger(TEMPLATE_LIMITS.memoryGiB).optional(),
		diskGiB: boundedPositiveInteger(TEMPLATE_LIMITS.diskGiB).optional(),
	})
);

export type TemplateResources = z.output<typeof templateResourcesSchema>;
export type TemplateGpu = z.output<typeof templateGpuSchema>;
export type TemplateResourceRequirements = z.output<
	typeof templateResourceRequirementsSchema
>;

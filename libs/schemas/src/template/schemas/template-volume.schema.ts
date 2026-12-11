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
	TEMPLATE_MOUNT_PATH_PATTERN,
	TEMPLATE_RESERVED_MOUNT_PATHS,
} from '../constants/template.constants.js';
import {
	boundedPositiveInteger,
	templateHelpSchema,
	templateIdentifierSchema,
} from './template-fields.schema.js';

const reservedMountPaths: readonly string[] = TEMPLATE_RESERVED_MOUNT_PATHS;

const volumeSize = boundedPositiveInteger(TEMPLATE_LIMITS.volumeSizeGiB);

export const templateVolumeSizeSchema = contract(
	'TemplateVolumeSize',
	z
		.strictObject({
			minimum: volumeSize,
			default: volumeSize,
			maximum: volumeSize,
		})
		.refine(
			(size) => size.minimum <= size.default && size.default <= size.maximum,
			{ error: 'The default size must lie between the minimum and maximum' }
		)
);

export const templateVolumeSchema = contract(
	'TemplateVolume',
	z.strictObject({
		name: templateIdentifierSchema,
		mountPath: z
			.string()
			.max(TEMPLATE_LIMITS.mountPathLength)
			.regex(TEMPLATE_MOUNT_PATH_PATTERN)
			.refine(
				(path) =>
					!reservedMountPaths.includes(normalizeMountPath(path)) &&
					!path.split('/').some(isRelativeSegment),
				{ error: 'Volumes cannot mount over system directories' }
			),
		sizeGiB: templateVolumeSizeSchema,
		description: templateHelpSchema,
		backup: z.boolean(),
	})
);

export function normalizeMountPath(path: string): string {
	return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

function isRelativeSegment(segment: string): boolean {
	return segment === '.' || segment === '..';
}

export type TemplateVolume = z.output<typeof templateVolumeSchema>;

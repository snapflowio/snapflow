/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreateSnapshot, OrganizationLimits } from '@snapflow/api-client';
import {
	parseCommandWords,
	SHELL_SYNTAX_MESSAGE,
} from '@snapflow/schemas/common/utils/command-words.util';
import { pinnedImageReferenceField } from '@snapflow/schemas/registry/fields/image-reference.field';
import { snapshotName } from '@snapflow/schemas/snapshot/fields/snapshot-name.field';
import * as z from 'zod';
import { toOptionalNumber, wholeNumberText } from '#lib/utils/format.ts';

export const CREATE_SNAPSHOT_STEPS = [
	{ key: 'source', title: 'Source' },
	{ key: 'runtime', title: 'Runtime' },
	{ key: 'review', title: 'Review' },
] as const;

const MINIMUM_RESOURCE = 1;

const optionalResource = (label: string, maximum: number) =>
	wholeNumberText({
		minimum: MINIMUM_RESOURCE,
		maximum,
		optional: true,
		message: `${label} must be between ${MINIMUM_RESOURCE} and ${maximum}`,
	});

export const createSnapshotSchema = (
	limits: Pick<
		OrganizationLimits,
		'maxCpuPerWorkload' | 'maxDiskPerWorkload' | 'maxMemoryPerWorkload'
	>
) =>
	z.object({
		cpu: optionalResource('CPU', limits.maxCpuPerWorkload),
		disk: optionalResource('Storage', limits.maxDiskPerWorkload),
		entrypoint: z
			.string()
			.refine(
				(value) => value.trim() === '' || parseCommandWords(value) !== null,
				SHELL_SYNTAX_MESSAGE
			),
		gpu: z.boolean(),
		gpuType: z.string(),
		imageName: pinnedImageReferenceField,
		memory: optionalResource('Memory', limits.maxMemoryPerWorkload),
		name: snapshotName,
	});

export type CreateSnapshotValues = z.infer<
	ReturnType<typeof createSnapshotSchema>
>;

export function createDefaultValues(): CreateSnapshotValues {
	return {
		cpu: '',
		disk: '',
		entrypoint: '',
		gpu: false,
		gpuType: '',
		imageName: '',
		memory: '',
		name: '',
	};
}

export function toCreateSnapshot(value: CreateSnapshotValues): CreateSnapshot {
	const entrypoint = value.entrypoint.trim();
	return {
		name: value.name.trim(),
		imageName: value.imageName.trim(),
		entrypoint: entrypoint
			? (parseCommandWords(entrypoint) ?? undefined)
			: undefined,
		cpu: toOptionalNumber(value.cpu),
		memory: toOptionalNumber(value.memory),
		disk: toOptionalNumber(value.disk),
		gpu: value.gpu ? 1 : undefined,
		gpuType: value.gpu && value.gpuType ? [value.gpuType] : undefined,
	};
}

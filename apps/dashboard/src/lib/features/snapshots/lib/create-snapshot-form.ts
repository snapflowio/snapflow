/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSnapshot,
	GpuType,
	type OrganizationLimits,
} from '@snapflow/api-client';
import { parse as parseShellWords } from 'shell-quote';
import * as z from 'zod';
import { toOptionalNumber } from '#lib/utils/format.ts';
import { containerImageReferenceSchema } from './container-image-reference.ts';

const SNAPSHOT_NAME_PATTERN = /^[a-zA-Z0-9_.\-:/]+$/;
const VARIABLE_SIGIL = '$';
const SHELL_SYNTAX_MESSAGE = "Wrap shell syntax in sh -c '…'";
export const DEFAULT_CPU = 2;
export const DEFAULT_MEMORY_GIB = 4;
export const DEFAULT_STORAGE_GIB = 10;

export const CREATE_SNAPSHOT_STEPS = [
	{ key: 'source', title: 'Source' },
	{ key: 'runtime', title: 'Runtime' },
	{ key: 'review', title: 'Review' },
] as const;

function keepVariableReference(name: string): string {
	return `${VARIABLE_SIGIL}${name}`;
}

export function parseEntrypoint(command: string): string[] | null {
	const words = parseShellWords(command, keepVariableReference);
	return words.every((word): word is string => typeof word === 'string')
		? words
		: null;
}

const optionalResource = (label: string, maximum: number) =>
	z
		.string()
		.refine(
			(value) =>
				value.trim() === '' ||
				(Number.isInteger(Number(value)) &&
					Number(value) >= 1 &&
					Number(value) <= maximum),
			`${label} must be between 1 and ${maximum}`
		);

export const createSnapshotSchema = (
	limits: Pick<
		OrganizationLimits,
		'maxCpuPerSandbox' | 'maxDiskPerSandbox' | 'maxMemoryPerSandbox'
	>
) =>
	z
		.object({
			cpu: optionalResource('CPU', limits.maxCpuPerSandbox),
			disk: optionalResource('Storage', limits.maxDiskPerSandbox),
			entrypoint: z
				.string()
				.refine(
					(value) => value.trim() === '' || parseEntrypoint(value) !== null,
					SHELL_SYNTAX_MESSAGE
				),
			gpu: z.boolean(),
			gpuType: z.union([z.literal(''), z.enum(GpuType)]),
			imageName: containerImageReferenceSchema,
			memory: optionalResource('Memory', limits.maxMemoryPerSandbox),
			name: z
				.string()
				.trim()
				.min(1, 'Snapshot name is required')
				.refine(
					(value) => SNAPSHOT_NAME_PATTERN.test(value),
					'Use letters, digits, dots, colons, slashes, and dashes'
				),
		})
		.superRefine((value, context) => {
			if (value.gpu && !value.gpuType) {
				context.addIssue({
					code: 'custom',
					path: ['gpuType'],
					message: 'Select a GPU type',
				});
			}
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
			? (parseEntrypoint(entrypoint) ?? undefined)
			: undefined,
		cpu: toOptionalNumber(value.cpu),
		memory: toOptionalNumber(value.memory),
		disk: toOptionalNumber(value.disk),
		gpu: value.gpu ? 1 : undefined,
		gpuType: value.gpu && value.gpuType ? [value.gpuType] : undefined,
	};
}

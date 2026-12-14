/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import { ORGANIZATION_ARCHIVE_INTERVAL_MINUTES } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import {
	keyValueEntries,
	keyValueEntrySchema,
	keyValueRowsSchema,
} from '#lib/components/form/key-value-rows.ts';
import {
	AUTO_ARCHIVE_OPTIONS,
	AUTO_DELETE_OPTIONS,
	AUTO_STOP_OPTIONS,
	DEFAULT_AUTO_STOP_MINUTES,
	intervalText,
	UNSET_INTERVAL_MINUTES,
} from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import {
	type SandboxResourceLimits,
	sandboxResourceText,
} from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';

export type ConfigurationMode = 'labels' | 'lifecycle' | 'resources';

const AUTO_STOP_DEFAULT_MINUTES = 0;
const SEVEN_DAYS_IN_MINUTES = 10_080;
const UNSET_OPTION_VALUE = '';

interface DurationOption {
	label: string;
	value: string;
}

function withUnsetOption(
	options: readonly DurationOption[],
	unset: DurationOption
): DurationOption[] {
	return options.map((option) =>
		option.value === UNSET_OPTION_VALUE ? unset : option
	);
}

export const EDIT_AUTO_STOP_OPTIONS = withUnsetOption(AUTO_STOP_OPTIONS, {
	label: `${DEFAULT_AUTO_STOP_MINUTES} minutes`,
	value: String(DEFAULT_AUTO_STOP_MINUTES),
});
export const EDIT_AUTO_ARCHIVE_OPTIONS = [
	...withUnsetOption(AUTO_ARCHIVE_OPTIONS, {
		label: 'Organization setting',
		value: String(ORGANIZATION_ARCHIVE_INTERVAL_MINUTES),
	}),
	{ label: '7 days', value: String(SEVEN_DAYS_IN_MINUTES) },
].sort((left, right) => Number(left.value) - Number(right.value));
export const EDIT_AUTO_DELETE_OPTIONS = withUnsetOption(AUTO_DELETE_OPTIONS, {
	label: 'Never',
	value: String(UNSET_INTERVAL_MINUTES),
});
const labelRowsSchema = keyValueRowsSchema('label');

const lifecycleInterval = (label: string) =>
	intervalText({ label, allowUnset: true });

export const configurationSchema = (
	limits: SandboxResourceLimits | undefined
) =>
	z
		.object({
			mode: z.enum(['labels', 'lifecycle', 'resources']),
			cpu: z.string(),
			memory: z.string(),
			disk: z.string(),
			autoStop: z.string(),
			autoArchive: z.string(),
			autoDelete: z.string(),
			labels: z.array(keyValueEntrySchema),
		})
		.superRefine((value, context) => {
			const validate = (
				field:
					| 'autoArchive'
					| 'autoDelete'
					| 'autoStop'
					| 'cpu'
					| 'disk'
					| 'memory',
				schema: z.ZodType<string>
			) => {
				const result = schema.safeParse(value[field]);
				if (!result.success) {
					context.addIssue({
						code: 'custom',
						message: result.error.issues[0]?.message ?? 'Invalid value',
						path: [field],
					});
				}
			};
			if (value.mode === 'resources') {
				validate('cpu', sandboxResourceText('CPU', limits?.maxCpuPerSandbox));
				validate(
					'memory',
					sandboxResourceText('Memory', limits?.maxMemoryPerSandbox)
				);
				validate(
					'disk',
					sandboxResourceText('Disk', limits?.maxDiskPerSandbox)
				);
			}
			if (value.mode === 'lifecycle') {
				validate('autoStop', lifecycleInterval('stop'));
				validate('autoArchive', lifecycleInterval('archive'));
				validate('autoDelete', lifecycleInterval('deletion'));
			}
			if (value.mode === 'labels') {
				for (const issue of labelRowsSchema.safeParse(value.labels).error
					?.issues ?? []) {
					context.addIssue({
						code: 'custom',
						message: issue.message,
						path: ['labels'],
					});
				}
			}
		});
export type ConfigurationValues = z.infer<
	ReturnType<typeof configurationSchema>
>;

export function configurationValues(
	mode: ConfigurationMode,
	sandbox: Sandbox
): ConfigurationValues {
	return {
		mode,
		cpu: String(sandbox.cpu),
		memory: String(sandbox.memory),
		disk: String(sandbox.disk),
		autoStop: String(sandbox.autoStopInterval ?? AUTO_STOP_DEFAULT_MINUTES),
		autoArchive: String(sandbox.autoArchiveInterval ?? UNSET_INTERVAL_MINUTES),
		autoDelete: String(sandbox.autoDeleteInterval ?? UNSET_INTERVAL_MINUTES),
		labels: keyValueEntries(sandbox.labels),
	};
}

export function configurationModalTitle(
	mode: ConfigurationMode | null
): string {
	if (mode === 'resources') return 'Resize resources';
	if (mode === 'lifecycle') return 'Edit lifecycle';
	return 'Edit labels';
}

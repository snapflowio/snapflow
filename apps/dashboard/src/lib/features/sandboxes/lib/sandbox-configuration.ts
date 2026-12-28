/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CpuClass, type Sandbox } from '@snapflow/api-client';
import {
	DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES,
	ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
} from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import { keyValueRowsSchema } from '#lib/components/form/key-value-rows.ts';
import {
	AUTO_ARCHIVE_OPTIONS,
	AUTO_DELETE_OPTIONS,
	AUTO_STOP_OPTIONS,
	intervalText,
	UNSET_INTERVAL_MINUTES,
} from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import {
	type SandboxResourceLimits,
	sandboxResourceText,
} from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';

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
	label: `${DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES} minutes`,
	value: String(DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES),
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

export const sandboxLabelsSchema = z.object({
	labels: keyValueRowsSchema('label'),
});

const lifecycleValuesSchema = z.object({
	autoStop: z.string(),
	autoArchive: z.string(),
	autoDelete: z.string(),
});

export const sandboxLifecycleSchema = z.object({
	autoStop: intervalText({ label: 'stop' }),
	autoArchive: intervalText({ label: 'archive' }),
	autoDelete: intervalText({ label: 'deletion', allowUnset: true }),
	baseline: lifecycleValuesSchema,
});

type SandboxLifecycleValues = z.output<typeof lifecycleValuesSchema>;
export type SandboxLifecycleForm = z.output<typeof sandboxLifecycleSchema>;

export function sandboxLifecycleValues(
	sandbox: Sandbox
): SandboxLifecycleValues {
	return {
		autoStop: String(sandbox.autoStopInterval ?? AUTO_STOP_DEFAULT_MINUTES),
		autoArchive: String(
			sandbox.autoArchiveInterval ?? ORGANIZATION_ARCHIVE_INTERVAL_MINUTES
		),
		autoDelete: String(sandbox.autoDeleteInterval ?? UNSET_INTERVAL_MINUTES),
	};
}

export function sandboxLifecycleForm({
	autoStop,
	autoArchive,
	autoDelete,
}: SandboxLifecycleValues): SandboxLifecycleForm {
	const values = { autoStop, autoArchive, autoDelete };
	return { ...values, baseline: values };
}

export const sandboxResourcesSchema = (
	limits: SandboxResourceLimits | undefined
) =>
	z.object({
		cpu: sandboxResourceText('CPU', limits?.maxCpuPerWorkload),
		cpuClass: z.enum(CpuClass),
		memoryGiB: sandboxResourceText('Memory', limits?.maxMemoryPerWorkload),
		diskGiB: sandboxResourceText('Disk', limits?.maxDiskPerWorkload),
	});

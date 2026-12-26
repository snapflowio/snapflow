/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineThresholds } from '@snapflow/api-client';
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import { parseWholeNumber } from '#lib/utils/format.ts';

const { MINIMUM, MAXIMUM } = MACHINE_THRESHOLD_PERCENT;
const INVALID_LIMIT = `Use ${MINIMUM} to ${MAXIMUM} percent, or leave it empty.`;

export type UsageAlertField = keyof MachineThresholds;
export type UsageAlertsDraft = Record<UsageAlertField, string>;

export const USAGE_ALERT_FIELDS = [
	{ key: 'cpuPercent', label: 'CPU' },
	{ key: 'memoryPercent', label: 'Memory' },
	{ key: 'diskPercent', label: 'Disk' },
] as const satisfies readonly { key: UsageAlertField; label: string }[];

export function usageAlertsDraft(limits: MachineThresholds): UsageAlertsDraft {
	return {
		cpuPercent: limits.cpuPercent?.toString() ?? '',
		memoryPercent: limits.memoryPercent?.toString() ?? '',
		diskPercent: limits.diskPercent?.toString() ?? '',
	};
}

function alertLimit(text: string): number | null {
	return parseWholeNumber(text, MINIMUM, MAXIMUM);
}

export function usageAlertErrors(
	draft: UsageAlertsDraft
): Partial<Record<UsageAlertField, string>> {
	return Object.fromEntries(
		USAGE_ALERT_FIELDS.filter(
			({ key }) => draft[key].trim() !== '' && alertLimit(draft[key]) === null
		).map(({ key }) => [key, INVALID_LIMIT])
	);
}

export function toMachineThresholds(
	draft: UsageAlertsDraft
): MachineThresholds {
	return {
		cpuPercent: alertLimit(draft.cpuPercent),
		memoryPercent: alertLimit(draft.memoryPercent),
		diskPercent: alertLimit(draft.diskPercent),
	};
}

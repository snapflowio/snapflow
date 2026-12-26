/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DEFAULT_WORKLOAD_STOP_GRACE_SECONDS,
	MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS,
} from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import type { SandboxStopOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { wholeNumberText } from '#lib/utils/format.ts';

export const STOP_GRACE_LABEL = 'Grace period (seconds)';
export const STOP_GRACE_PLACEHOLDER = 'Workload default';
export const STOP_GRACE_HINT = `Seconds the workload gets to exit after its stop signal before it is killed. Leave empty to use the workload's grace period, ${DEFAULT_WORKLOAD_STOP_GRACE_SECONDS} seconds unless it sets one.`;

export const stopSandboxSchema = z.object({
	gracePeriodSeconds: wholeNumberText({
		optional: true,
		maximum: MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS,
		message: `Enter 0 to ${MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS} seconds`,
	}),
});

type StopSandboxValues = z.input<typeof stopSandboxSchema>;

export function stopSandboxValues(
	stop: SandboxStopOptions | undefined
): StopSandboxValues {
	const grace = stop?.gracePeriodSeconds;
	return { gracePeriodSeconds: grace === undefined ? '' : String(grace) };
}

export function toStopOptions(value: StopSandboxValues): SandboxStopOptions {
	const { gracePeriodSeconds } = stopSandboxSchema.parse(value);
	return gracePeriodSeconds === ''
		? {}
		: { gracePeriodSeconds: Number(gracePeriodSeconds) };
}

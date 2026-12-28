/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import { sinceCutoff } from '@snapflow/schemas/log/utils/log-since.util';
import { METRIC_MAXIMUM_POINTS } from '../constants/metric.constants';

export interface MetricWindow {
	start: Date;
	stepSeconds: number;
}

export function metricWindow(
	since: string,
	now: Date,
	retentionHours: number,
	steps: readonly [number, ...number[]]
): MetricWindow {
	const start = new Date(
		Math.max(
			sinceCutoff(since, now)?.getTime() ?? 0,
			now.getTime() - retentionHours * MILLISECONDS_PER_HOUR
		)
	);
	const seconds = (now.getTime() - start.getTime()) / MILLISECONDS_PER_SECOND;
	return {
		start,
		stepSeconds:
			steps.find((step) => seconds / step <= METRIC_MAXIMUM_POINTS) ??
			Math.max(...steps),
	};
}

export function previousStepStart(start: Date, stepSeconds: number): Date {
	const stepMilliseconds = stepSeconds * MILLISECONDS_PER_SECOND;
	return new Date(
		(Math.floor(start.getTime() / stepMilliseconds) - 1) * stepMilliseconds
	);
}

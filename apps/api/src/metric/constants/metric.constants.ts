/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	METRIC_SAMPLE_INTERVAL_SECONDS,
	REQUEST_METRIC_INTERVAL_SECONDS,
} from '@snapflow/schemas/metric/constants/metric.constants';

export const MACHINE_METRIC_LIMITS = {
	MAXIMUM_SAMPLES_PER_REPORT: 256,
} as const;

export const REQUEST_METRIC_LIMITS = {
	MAXIMUM_SAMPLES_PER_REPORT: 1_000,
	REPORT_DELAY_SECONDS: 30,
} as const;

export const METRIC_MAXIMUM_POINTS = 400;

export const REQUEST_METRIC_STEP_SECONDS = [
	REQUEST_METRIC_INTERVAL_SECONDS,
	300,
	900,
	3_600,
] as const;

export const WORKLOAD_METRIC_STEP_SECONDS = [
	METRIC_SAMPLE_INTERVAL_SECONDS,
	...REQUEST_METRIC_STEP_SECONDS,
] as const;

export const LATENCY_BUCKET_LIMITS_MILLISECONDS = [
	5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000,
] as const;

export const LATENCY_BUCKET_COUNT =
	LATENCY_BUCKET_LIMITS_MILLISECONDS.length + 1;

export const LATENCY_QUANTILE = { TYPICAL: 0.5, SLOW: 0.95 } as const;

export const METRIC_RETENTION = {
	JOB: 'prune-expired-workload-metric-samples',
	BATCH_SIZE: 5_000,
	MAXIMUM_BATCHES: 20,
} as const;

export const PERCENT = 100;

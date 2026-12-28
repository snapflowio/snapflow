/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	LATENCY_BUCKET_COUNT,
	LATENCY_BUCKET_LIMITS_MILLISECONDS,
	LATENCY_QUANTILE,
	REQUEST_METRIC_LIMITS,
} from '../constants/metric.constants';
import type {
	RequestMetricsDto,
	RequestTotalsDto,
} from '../dto/request-metrics.dto';
import type { ServiceRequestMetric } from '../entities/service-request-metric.entity';
import type { MetricWindow } from './metric-window.util';

type RequestCounts = Pick<
	ServiceRequestMetric,
	'successes' | 'redirects' | 'clientErrors' | 'serverErrors' | 'latencyCounts'
>;

export interface RequestMetricWindow {
	startMilliseconds: number;
	endMilliseconds: number;
	stepSeconds: number;
}

export function requestMetricWindow(
	{ start, stepSeconds }: MetricWindow,
	now: Date
): RequestMetricWindow {
	const reportedAt =
		now.getTime() -
		REQUEST_METRIC_LIMITS.REPORT_DELAY_SECONDS * MILLISECONDS_PER_SECOND;
	return {
		startMilliseconds: stepStart(start.getTime(), stepSeconds),
		endMilliseconds: stepStart(reportedAt, stepSeconds),
		stepSeconds,
	};
}

export function requestMetrics(
	rows: readonly ServiceRequestMetric[],
	{ startMilliseconds, endMilliseconds, stepSeconds }: RequestMetricWindow
): RequestMetricsDto {
	const total = emptyCounts();
	const steps = new Map<number, RequestCounts>();
	for (
		let start = startMilliseconds;
		start < endMilliseconds;
		start += stepSeconds * MILLISECONDS_PER_SECOND
	) {
		steps.set(start, emptyCounts());
	}
	for (const row of rows) {
		const step = steps.get(stepStart(row.startedAt.getTime(), stepSeconds));
		if (!step) continue;
		addCounts(step, row);
		addCounts(total, row);
	}
	return {
		intervalSeconds: stepSeconds,
		totals: toTotals(total),
		points: [...steps].map(([start, counts]) => ({
			time: new Date(start).toISOString(),
			...toTotals(counts),
		})),
	};
}

function stepStart(milliseconds: number, stepSeconds: number): number {
	const step = stepSeconds * MILLISECONDS_PER_SECOND;
	return Math.floor(milliseconds / step) * step;
}

function emptyCounts(): RequestCounts {
	return {
		successes: 0,
		redirects: 0,
		clientErrors: 0,
		serverErrors: 0,
		latencyCounts: new Array<number>(LATENCY_BUCKET_COUNT).fill(0),
	};
}

function addCounts(target: RequestCounts, added: RequestCounts): void {
	target.successes += added.successes;
	target.redirects += added.redirects;
	target.clientErrors += added.clientErrors;
	target.serverErrors += added.serverErrors;
	target.latencyCounts = target.latencyCounts.map(
		(value, index) => value + (added.latencyCounts[index] ?? 0)
	);
}

function toTotals({
	latencyCounts,
	...counts
}: RequestCounts): RequestTotalsDto {
	return {
		...counts,
		typicalLatencyMilliseconds: latencyQuantile(
			latencyCounts,
			LATENCY_QUANTILE.TYPICAL
		),
		slowLatencyMilliseconds: latencyQuantile(
			latencyCounts,
			LATENCY_QUANTILE.SLOW
		),
	};
}

function latencyQuantile(
	counts: readonly number[],
	quantile: number
): number | null {
	const rank = counts.reduce((sum, value) => sum + value, 0) * quantile;
	if (rank === 0) return null;
	let below = 0;
	let lower = 0;
	for (const [index, upper] of LATENCY_BUCKET_LIMITS_MILLISECONDS.entries()) {
		const inside = counts[index] ?? 0;
		if (below + inside >= rank) {
			return lower + ((rank - below) / inside) * (upper - lower);
		}
		below += inside;
		lower = upper;
	}
	return lower;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RequestMetricPoint, RequestTotals } from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type {
	LineChartPoint,
	LineChartSeries,
} from '#lib/components/charts/line-chart-option.ts';
import { DISPLAY_LOCALE, PERCENT_SCALE } from '#lib/utils/format.ts';

const millisecondsFormat = new Intl.NumberFormat(DISPLAY_LOCALE, {
	style: 'unit',
	unit: 'millisecond',
	maximumFractionDigits: 0,
});
const secondsFormat = new Intl.NumberFormat(DISPLAY_LOCALE, {
	style: 'unit',
	unit: 'second',
	maximumFractionDigits: 1,
});

export function formatResponseTime(milliseconds: number): string {
	return milliseconds < MILLISECONDS_PER_SECOND
		? millisecondsFormat.format(milliseconds)
		: secondsFormat.format(milliseconds / MILLISECONDS_PER_SECOND);
}

export function requestCount({
	successes,
	redirects,
	clientErrors,
	serverErrors,
}: RequestTotals): number {
	return successes + redirects + clientErrors + serverErrors;
}

export function serverErrorPercent(totals: RequestTotals): number {
	return (totals.serverErrors / requestCount(totals)) * PERCENT_SCALE;
}

function series(
	points: readonly RequestMetricPoint[],
	value: (point: RequestMetricPoint) => number | null
): LineChartPoint[] {
	return points.flatMap((point) => {
		const current = value(point);
		return current === null
			? []
			: [{ time: Date.parse(point.time), value: current }];
	});
}

export interface RequestCharts {
	requests: LineChartSeries[];
	failures: LineChartSeries[];
	responseTime: LineChartSeries[];
}

export function requestCharts(
	points: readonly RequestMetricPoint[]
): RequestCharts {
	return {
		requests: [
			{
				name: 'Requests',
				tone: 'primary',
				points: series(points, requestCount),
			},
		],
		failures: [
			{
				name: 'Server errors (5xx)',
				tone: 'primary',
				points: series(points, ({ serverErrors }) => serverErrors),
			},
			{
				name: 'Client errors (4xx)',
				tone: 'secondary',
				points: series(points, ({ clientErrors }) => clientErrors),
			},
		],
		responseTime: [
			{
				name: 'Slowest 5%',
				tone: 'primary',
				points: series(points, (point) => point.slowLatencyMilliseconds),
			},
			{
				name: 'Typical',
				tone: 'secondary',
				points: series(points, (point) => point.typicalLatencyMilliseconds),
			},
		],
	};
}

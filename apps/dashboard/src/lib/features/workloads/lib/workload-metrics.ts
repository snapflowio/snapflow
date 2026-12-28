/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	ContainerMetricPoint,
	ContainerMetricSeries,
} from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { formatByteRate } from '@snapflow/schemas/common/utils/format-bytes.util';
import type {
	LineChartPoint,
	LineChartSeries,
} from '#lib/components/charts/line-chart-option.ts';

const PERCENT_DECIMALS = 1;

type MetricField = Exclude<keyof ContainerMetricPoint, 'time'>;

export function formatMetricPercent(value: number): string {
	return `${value.toFixed(PERCENT_DECIMALS)}%`;
}

export function metricSeriesKey({
	workloadId,
	container,
}: ContainerMetricSeries): string {
	return `${workloadId}:${container}`;
}

export function selectedMetricSeries(
	series: readonly ContainerMetricSeries[],
	key: string
): ContainerMetricSeries | undefined {
	return (
		series.find((entry) => metricSeriesKey(entry) === key) ??
		series.find(({ points }) => points.length > 0) ??
		series.at(0)
	);
}

function gauge(
	points: readonly ContainerMetricPoint[],
	field: MetricField
): LineChartPoint[] {
	return points.map((point) => ({
		time: Date.parse(point.time),
		value: point[field],
	}));
}

function rate(
	points: readonly ContainerMetricPoint[],
	field: MetricField
): LineChartPoint[] {
	return points.slice(1).flatMap((point, index) => {
		const previous = points[index];
		if (!previous) return [];
		const time = Date.parse(point.time);
		const seconds =
			(time - Date.parse(previous.time)) / MILLISECONDS_PER_SECOND;
		const delta = point[field] - previous[field];
		return seconds > 0 && delta >= 0 ? [{ time, value: delta / seconds }] : [];
	});
}

export interface WorkloadMetricCharts {
	cpu: LineChartSeries[];
	memory: LineChartSeries[];
	network: LineChartSeries[];
	disk: LineChartSeries[];
}

export function metricCharts(
	points: readonly ContainerMetricPoint[]
): WorkloadMetricCharts {
	return {
		cpu: [
			{ name: 'CPU', tone: 'primary', points: gauge(points, 'cpuPercent') },
		],
		memory: [
			{ name: 'Memory', tone: 'primary', points: gauge(points, 'memoryBytes') },
		],
		network: [
			{ name: 'In', tone: 'primary', points: rate(points, 'networkRxBytes') },
			{
				name: 'Out',
				tone: 'secondary',
				points: rate(points, 'networkTxBytes'),
			},
		],
		disk: [
			{ name: 'Read', tone: 'primary', points: rate(points, 'blockReadBytes') },
			{
				name: 'Write',
				tone: 'secondary',
				points: rate(points, 'blockWriteBytes'),
			},
		],
	};
}

export function latestRates(series: readonly LineChartSeries[]): string | null {
	const latest = series.map(({ points }) => points.at(-1)?.value);
	return latest.every((value) => value !== undefined)
		? latest.map((value) => formatByteRate(value ?? 0)).join(' / ')
		: null;
}

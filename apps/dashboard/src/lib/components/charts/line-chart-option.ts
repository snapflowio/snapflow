/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { withAlpha } from './chart-config.ts';
import {
	CHART_AXIS_FONT_FAMILY,
	CHART_AXIS_FONT_SIZE_PX,
	CHART_AXIS_LABEL_MARGIN_PX,
	CHART_GRID_INSET_PX,
	CHART_GRID_LINE_OPACITY,
	CHART_GRID_TOP_PX,
	CHART_INTRO_MILLISECONDS,
	CHART_Y_SPLITS,
} from './chart-layout.ts';
import type { ChartOption } from './echarts.ts';

const LINE_WIDTH_PX = 1.5;
const GRID_LINE_WIDTH_PX = 1;
const TOOLTIP_BORDER_WIDTH_PX = 1;
const AREA_TOP_ALPHA = 0.24;
const AREA_BOTTOM_ALPHA = 0;
const X_SPLITS = 4;
const SMALLEST_TIME_SPAN_MINUTES = 15;
const SMALLEST_TIME_SPAN_MILLISECONDS =
	SMALLEST_TIME_SPAN_MINUTES * MILLISECONDS_PER_MINUTE;
const SMALLEST_BYTE_INTERVAL = 1;
const BINARY_BASE = 2;
const SMALLEST_SPLIT_COUNT = 1;

export interface LineChartPalette {
	primary: string;
	secondary: string;
	axis: string;
	grid: string;
	surface: string;
	text: string;
}

export type LineSeriesTone = 'primary' | 'secondary';

const LINE_TYPES = {
	primary: 'solid',
	secondary: 'dashed',
} as const satisfies Record<LineSeriesTone, string>;

export interface LineChartPoint {
	time: number;
	value: number;
}

export interface LineChartSeries {
	name: string;
	tone: LineSeriesTone;
	points: readonly LineChartPoint[];
}

export interface LineChartOptionInput {
	series: readonly LineChartSeries[];
	palette: LineChartPalette;
	animate: boolean;
	maximum?: number;
	smallestScale?: number;
	byteScale?: boolean;
	valueFormat: (value: number) => string;
}

interface ValueAxisScale {
	max: number;
	interval: number;
}

function binaryAxisScale(series: readonly LineChartSeries[]): ValueAxisScale {
	const highest = series.reduce(
		(top, { points }) =>
			points.reduce((pointTop, { value }) => Math.max(pointTop, value), top),
		0
	);
	const interval = Math.max(
		SMALLEST_BYTE_INTERVAL,
		BINARY_BASE ** Math.ceil(Math.log2(highest / CHART_Y_SPLITS))
	);
	return {
		interval,
		max:
			interval * Math.max(SMALLEST_SPLIT_COUNT, Math.ceil(highest / interval)),
	};
}

function valueAxisScale(
	series: readonly LineChartSeries[],
	maximum: number | undefined,
	smallestScale: number,
	byteScale: boolean
) {
	if (maximum !== undefined)
		return { max: maximum, interval: maximum / CHART_Y_SPLITS };
	if (byteScale) return binaryAxisScale(series);
	return {
		max: ({ max }: { max: number }) =>
			max < smallestScale ? smallestScale : null,
		interval: undefined,
	};
}

function areaFill(color: string) {
	return {
		type: 'linear' as const,
		x: 0,
		y: 0,
		x2: 0,
		y2: 1,
		colorStops: [
			{ offset: 0, color: withAlpha(color, AREA_TOP_ALPHA) },
			{ offset: 1, color: withAlpha(color, AREA_BOTTOM_ALPHA) },
		],
	};
}

export function buildLineChartOption({
	series,
	palette,
	animate,
	maximum,
	smallestScale = 0,
	byteScale = false,
	valueFormat,
}: LineChartOptionInput): ChartOption {
	const axisLabel = {
		color: palette.axis,
		fontFamily: CHART_AXIS_FONT_FAMILY,
		fontSize: CHART_AXIS_FONT_SIZE_PX,
		margin: CHART_AXIS_LABEL_MARGIN_PX,
		hideOverlap: true,
	};
	return {
		animation: animate,
		animationDuration: CHART_INTRO_MILLISECONDS,
		grid: {
			left: CHART_GRID_INSET_PX,
			right: CHART_GRID_INSET_PX,
			top: CHART_GRID_TOP_PX,
			bottom: CHART_GRID_INSET_PX,
			outerBoundsMode: 'same',
			outerBoundsContain: 'axisLabel',
		},
		tooltip: {
			trigger: 'axis',
			confine: true,
			backgroundColor: palette.surface,
			borderColor: palette.grid,
			borderWidth: TOOLTIP_BORDER_WIDTH_PX,
			textStyle: {
				color: palette.text,
				fontFamily: CHART_AXIS_FONT_FAMILY,
				fontSize: CHART_AXIS_FONT_SIZE_PX,
			},
			axisPointer: {
				type: 'line',
				lineStyle: { color: palette.axis, width: GRID_LINE_WIDTH_PX },
			},
			valueFormatter: (value) => valueFormat(Number(value)),
		},
		xAxis: {
			type: 'time',
			min: ({ min, max }: { min: number; max: number }) =>
				Math.min(min, max - SMALLEST_TIME_SPAN_MILLISECONDS),
			splitNumber: X_SPLITS,
			axisLine: { show: false },
			axisTick: { show: false },
			axisLabel,
		},
		yAxis: {
			type: 'value',
			min: 0,
			...valueAxisScale(series, maximum, smallestScale, byteScale),
			splitNumber: CHART_Y_SPLITS,
			axisLine: { show: false },
			axisTick: { show: false },
			splitLine: {
				lineStyle: {
					color: palette.grid,
					width: GRID_LINE_WIDTH_PX,
					opacity: CHART_GRID_LINE_OPACITY,
				},
			},
			axisLabel: { ...axisLabel, formatter: valueFormat },
		},
		series: series.map(({ name, tone, points }) => ({
			type: 'line',
			name,
			showSymbol: points.length === 1,
			smooth: false,
			itemStyle: { color: palette[tone] },
			lineStyle: {
				color: palette[tone],
				width: LINE_WIDTH_PX,
				type: LINE_TYPES[tone],
			},
			areaStyle: { color: areaFill(palette[tone]) },
			emphasis: { disabled: true },
			data: points.map(({ time, value }) => [time, value]),
		})),
	};
}

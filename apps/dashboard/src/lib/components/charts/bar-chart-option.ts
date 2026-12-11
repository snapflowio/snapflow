/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { withAlpha } from './chart-config.ts';
import {
	CHART_AXIS_FONT_FAMILY,
	CHART_AXIS_FONT_SIZE_PX,
	CHART_AXIS_LABEL_MARGIN_PX,
	CHART_COMPACT_GRID_TOP_PX,
	CHART_GRID_INSET_PX,
	CHART_GRID_LINE_OPACITY,
	CHART_GRID_TOP_PX,
	CHART_INTRO_MILLISECONDS,
	CHART_Y_SPLITS,
} from './chart-layout.ts';
import type { ChartOption } from './echarts.ts';

const BAR_RADIUS_PX = 3;
const BAR_MAX_WIDTH_PX = 8;
const COMPACT_BAR_MAX_WIDTH_PX = 10;
const CURSOR_BAND_WIDTH = '88%';
const DIMMED_OPACITY = 0.6;
const FULL_OPACITY = 1;
const GRID_LINE_WIDTH_PX = 1;
const FILL_FADE_ALPHA = 0.35;
const CURSOR_EXTENT = 1;
const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const DATA_AXIS = 0;
const CURSOR_AXIS = 1;
const INTRO_EASING = 'cubicOut';
const INTRO_STAGGER_MILLISECONDS = 12;

export type BarChartVariant = 'default' | 'compact';

export interface BarChartPalette {
	bar: string;
	highlight: string;
	axis: string;
	grid: string;
	cursor: string;
}

export interface BarChartPoint {
	label: string;
	value: number;
}

export interface BarChartOptionInput {
	data: readonly BarChartPoint[];
	label: string;
	palette: BarChartPalette;
	variant: BarChartVariant;
	animate: boolean;
	highlightIndex: number | null;
	hoverIndex: number | null;
	xFormat?: (label: string, index: number) => string;
	yFormat?: (value: number) => string;
}

function fadingFill(color: string) {
	return {
		type: 'linear' as const,
		x: 0,
		y: 0,
		x2: 0,
		y2: 1,
		colorStops: [
			{ offset: 0, color },
			{ offset: 1, color: withAlpha(color, FILL_FADE_ALPHA) },
		],
	};
}

function barFill(input: BarChartOptionInput, index: number) {
	return index === input.highlightIndex
		? input.palette.highlight
		: fadingFill(input.palette.bar);
}

function barOpacity(input: BarChartOptionInput, index: number): number {
	if (input.hoverIndex === null || input.hoverIndex === index) {
		return FULL_OPACITY;
	}
	return DIMMED_OPACITY;
}

function edgeLabelsOnly(lastIndex: number) {
	return (index: number) => index === 0 || index === lastIndex;
}

export function buildBarChartOption(input: BarChartOptionInput): ChartOption {
	const { palette, data } = input;
	const compact = input.variant === 'compact';
	const categories = data.map((point) => point.label);
	const axisLabel = {
		show: true,
		color: palette.axis,
		fontFamily: CHART_AXIS_FONT_FAMILY,
		fontSize: CHART_AXIS_FONT_SIZE_PX,
		margin: CHART_AXIS_LABEL_MARGIN_PX,
	};
	return {
		animation: input.animate,
		animationDuration: CHART_INTRO_MILLISECONDS,
		animationEasing: INTRO_EASING,
		animationDelay: (index: number) => index * INTRO_STAGGER_MILLISECONDS,
		aria: { enabled: true, label: { description: input.label } },
		grid: {
			left: compact ? 0 : CHART_GRID_INSET_PX,
			right: compact ? 0 : CHART_GRID_INSET_PX,
			top: compact ? CHART_COMPACT_GRID_TOP_PX : CHART_GRID_TOP_PX,
			bottom: compact ? 0 : CHART_GRID_INSET_PX,
			containLabel: true,
		},
		xAxis: [
			{
				type: 'category',
				data: categories,
				axisLine: {
					show: compact,
					lineStyle: { color: palette.grid, width: GRID_LINE_WIDTH_PX },
				},
				axisTick: { show: false },
				axisLabel: {
					...axisLabel,
					formatter: input.xFormat,
					...(compact
						? {
								interval: edgeLabelsOnly(data.length - 1),
								alignMinLabel: 'left' as const,
								alignMaxLabel: 'right' as const,
							}
						: {}),
				},
			},
			{ type: 'category', data: categories, show: false },
		],
		yAxis: [
			{
				type: 'value',
				splitNumber: CHART_Y_SPLITS,
				axisLine: { show: false },
				axisTick: { show: false },
				splitLine: {
					show: !compact,
					lineStyle: {
						color: palette.grid,
						width: GRID_LINE_WIDTH_PX,
						opacity: CHART_GRID_LINE_OPACITY,
					},
				},
				axisLabel: {
					...axisLabel,
					show: !compact,
					formatter: input.yFormat,
				},
			},
			{ type: 'value', show: false, min: 0, max: CURSOR_EXTENT },
		],
		series: [
			{
				type: 'bar',
				xAxisIndex: CURSOR_AXIS,
				yAxisIndex: CURSOR_AXIS,
				barWidth: CURSOR_BAND_WIDTH,
				cursor: 'default',
				animation: false,
				z: 0,
				data: data.map((_, index) => ({
					value: CURSOR_EXTENT,
					itemStyle: {
						color: index === input.hoverIndex ? palette.cursor : TRANSPARENT,
						borderRadius: BAR_RADIUS_PX,
					},
				})),
				emphasis: { disabled: true },
			},
			{
				type: 'bar',
				xAxisIndex: DATA_AXIS,
				yAxisIndex: DATA_AXIS,
				barMaxWidth: compact ? COMPACT_BAR_MAX_WIDTH_PX : BAR_MAX_WIDTH_PX,
				cursor: 'default',
				z: 1,
				data: data.map((point, index) => ({
					value: point.value,
					itemStyle: {
						color: barFill(input, index),
						opacity: barOpacity(input, index),
						borderRadius: [BAR_RADIUS_PX, BAR_RADIUS_PX, 0, 0],
					},
				})),
				emphasis: { disabled: true },
			},
		],
	};
}

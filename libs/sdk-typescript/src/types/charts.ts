/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
	Chart as GeneratedChart,
	ChartElement as GeneratedChartElement,
} from '@snapflow/toolbox-api-client';

export enum ChartType {
	LINE = 'line',
	SCATTER = 'scatter',
	BAR = 'bar',
	PIE = 'pie',
	BOX_AND_WHISKER = 'box_and_whisker',
	COMPOSITE_CHART = 'composite_chart',
	UNKNOWN = 'unknown',
}

export type ChartValue = string | number | null;

export type ChartElement = Omit<GeneratedChartElement, 'points'> & {
	points?: ChartValue[][];
};
export type Chart = Omit<
	GeneratedChart,
	'x_ticks' | 'y_ticks' | 'elements' | 'charts'
> & {
	x_ticks?: ChartValue[];
	y_ticks?: ChartValue[];
	elements?: ChartElement[];
	charts?: Chart[];
};

export type Chart2D = Pick<
	Chart,
	'type' | 'title' | 'png' | 'x_label' | 'y_label' | 'elements'
>;
export type PointChart = Pick<
	Chart,
	| 'type'
	| 'title'
	| 'png'
	| 'x_label'
	| 'y_label'
	| 'x_ticks'
	| 'y_ticks'
	| 'x_tick_labels'
	| 'y_tick_labels'
	| 'x_scale'
	| 'y_scale'
	| 'elements'
>;
export type LineChart = PointChart & { type: 'line' };
export type ScatterChart = PointChart & { type: 'scatter' };
export type BarChart = Chart2D & { type: 'bar' };
export type PieChart = Pick<Chart, 'type' | 'title' | 'png' | 'elements'> & {
	type: 'pie';
};
export type BoxAndWhiskerChart = Chart2D & { type: 'box_and_whisker' };
export type CompositeChart = Pick<
	Chart,
	'type' | 'title' | 'png' | 'charts'
> & { type: 'composite_chart' };

export type PointData = Pick<ChartElement, 'label' | 'points'>;
export type BarData = Pick<ChartElement, 'group' | 'label' | 'value'>;
export type PieData = Pick<ChartElement, 'angle' | 'label' | 'radius'>;
export type BoxAndWhiskerData = Pick<
	ChartElement,
	'first_quartile' | 'label' | 'max' | 'median' | 'min' | 'outliers'
>;

export function parseChart(chart: GeneratedChart): Chart {
	switch (chart.type) {
		case ChartType.LINE:
			return chart as LineChart;
		case ChartType.SCATTER:
			return chart as ScatterChart;
		case ChartType.BAR:
			return chart as BarChart;
		case ChartType.PIE:
			return chart as PieChart;
		case ChartType.BOX_AND_WHISKER:
			return chart as BoxAndWhiskerChart;
		case ChartType.COMPOSITE_CHART:
			return chart as CompositeChart;
		default:
			return chart as Chart;
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

type IconShape =
	| readonly ['path', { d: string }]
	| readonly ['circle', { cx: number; cy: number; r: number }]
	| readonly [
			'rect',
			{ x: number; y: number; width: number; height: number; rx: number },
	  ]
	| readonly ['ellipse', { cx: number; cy: number; rx: number; ry: number }];

export const IconPaint = {
	Lucide: 'lucide',
	Stroke: 'stroke',
	Fill: 'fill',
} as const;

type IconPaint = (typeof IconPaint)[keyof typeof IconPaint];

type IconDefinition = {
	viewBox: string;
	paint: IconPaint;
	shapes: readonly IconShape[];
};

const LUCIDE_VIEW_BOX = '0 0 24 24';

export const UI_ICONS = {
	terminalWindow: {
		viewBox: '0 0 16 14',
		paint: IconPaint.Fill,
		shapes: [
			[
				'path',
				{
					d: 'M3 0C1.34 0 0 1.34 0 3V11C0 12.66 1.34 14 3 14H13C14.66 14 16 12.66 16 11V3C16 1.34 14.66 0 13 0H3ZM1 3C1 1.9 1.9 1 3 1H13C14.1 1 15 1.9 15 3V4H1V3ZM1 5H15V11C15 12.1 14.1 13 13 13H3C1.9 13 1 12.1 1 11V5Z',
				},
			],
			['circle', { cx: 3.5, cy: 2.5, r: 0.75 }],
			['circle', { cx: 5.75, cy: 2.5, r: 0.75 }],
			['circle', { cx: 8, cy: 2.5, r: 0.75 }],
		],
	},
	database: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['ellipse', { cx: 12, cy: 5, rx: 9, ry: 3 }],
			['path', { d: 'M3 5V19A9 3 0 0 0 21 19V5' }],
			['path', { d: 'M3 12A9 3 0 0 0 21 12' }],
		],
	},
	cpu: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			[
				'path',
				{
					d: 'M12 20v2M12 2v2M17 20v2M17 2v2M2 12h2M2 17h2M2 7h2M20 12h2M20 17h2M20 7h2M7 20v2M7 2v2',
				},
			],
			['rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }],
			['rect', { x: 8, y: 8, width: 8, height: 8, rx: 1 }],
		],
	},
	credit: {
		viewBox: '-1 -2 24 24',
		paint: IconPaint.Stroke,
		shapes: [
			['circle', { cx: 10.25, cy: 9.75, r: 8.5 }],
			['circle', { cx: 10.25, cy: 9.75, r: 3.5 }],
		],
	},
	search: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['path', { d: 'm21 21-4.34-4.34' }],
			['circle', { cx: 11, cy: 11, r: 8 }],
		],
	},
	plus: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['path', { d: 'M5 12h14' }],
			['path', { d: 'M12 5v14' }],
		],
	},
	arrowLeft: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['path', { d: 'm12 19-7-7 7-7' }],
			['path', { d: 'M19 12H5' }],
		],
	},
	globe: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['circle', { cx: 12, cy: 12, r: 10 }],
			['path', { d: 'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20' }],
			['path', { d: 'M2 12h20' }],
		],
	},
	layoutGrid: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1 }],
			['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1 }],
			['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1 }],
			['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1 }],
		],
	},
	layoutTemplate: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			['rect', { x: 3, y: 3, width: 18, height: 7, rx: 1 }],
			['rect', { x: 3, y: 14, width: 9, height: 7, rx: 1 }],
			['rect', { x: 16, y: 14, width: 5, height: 7, rx: 1 }],
		],
	},
	layers: {
		viewBox: LUCIDE_VIEW_BOX,
		paint: IconPaint.Lucide,
		shapes: [
			[
				'path',
				{
					d: 'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z',
				},
			],
			[
				'path',
				{
					d: 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12',
				},
			],
			[
				'path',
				{
					d: 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17',
				},
			],
		],
	},
} as const satisfies Record<string, IconDefinition>;

export type UiIconName = keyof typeof UI_ICONS;

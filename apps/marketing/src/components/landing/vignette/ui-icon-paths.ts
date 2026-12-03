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

type IconDefinition = {
	viewBox: string;
	strokeWidth: number;
	filled?: boolean;
	shapes: readonly IconShape[];
};

const LUCIDE_VIEW_BOX = '0 0 24 24';
const LUCIDE_STROKE = 2;
const SNAPFLOW_STROKE = 1.55;

export const UI_ICONS = {
	terminal: {
		viewBox: '0 0 16 14',
		strokeWidth: 0,
		filled: true,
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
	image: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [
			['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }],
			['circle', { cx: 9, cy: 9, r: 2 }],
			['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }],
		],
	},
	database: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [
			['ellipse', { cx: 12, cy: 5, rx: 9, ry: 3 }],
			['path', { d: 'M3 5V19A9 3 0 0 0 21 19V5' }],
			['path', { d: 'M3 12A9 3 0 0 0 21 12' }],
		],
	},
	cpu: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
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
	hex: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: SNAPFLOW_STROKE,
		shapes: [
			['path', { d: 'M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z' }],
			['circle', { cx: 12, cy: 12, r: 4 }],
		],
	},
	key: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [
			[
				'path',
				{
					d: 'm2 21 9.6-9.6M7.5 15.5l2.3 2.3a1 1 0 0 1 0 1.4l-2.1 2.1a1 1 0 0 1-1.4 0L4 19',
				},
			],
			['circle', { cx: 15.5, cy: 7.5, r: 5.5 }],
		],
	},
	credit: {
		viewBox: '-1 -2 24 24',
		strokeWidth: SNAPFLOW_STROKE,
		shapes: [
			['circle', { cx: 10.25, cy: 9.75, r: 8.5 }],
			['circle', { cx: 10.25, cy: 9.75, r: 3.5 }],
		],
	},
	server: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [
			['rect', { x: 2, y: 2, width: 20, height: 8, rx: 2 }],
			['rect', { x: 2, y: 14, width: 20, height: 8, rx: 2 }],
			['path', { d: 'M6 6h.01M6 18h.01' }],
		],
	},
	search: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [
			['path', { d: 'm21 21-4.34-4.34' }],
			['circle', { cx: 11, cy: 11, r: 8 }],
		],
	},
	chevronRight: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [['path', { d: 'm9 18 6-6-6-6' }]],
	},
	check: {
		viewBox: LUCIDE_VIEW_BOX,
		strokeWidth: LUCIDE_STROKE,
		shapes: [['path', { d: 'M20 6 9 17l-5-5' }]],
	},
} as const satisfies Record<string, IconDefinition>;

export type UiIconName = keyof typeof UI_ICONS;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export type GeoPoint = readonly [longitude: number, latitude: number];

export const MAP_PART = {
	field: 'field',
} as const;

export const MAP_FRAME_RATE = 30;

export const MAP_TONES = [
	'--bg',
	'--surface-1',
	'--surface-3',
	'--surface-5',
	'--surface-7',
	'--text-disabled',
] as const;

export const PROJECTION = {
	centerLongitude: 12,
	northLatitude: 78,
	southLatitude: -56,
	millerScale: 1.25,
	millerFactor: 0.4,
	inverseSteps: 3,
} as const;

export const FIT = {
	narrowBelow: 768,
	wide: { scale: 1.06, left: -0.01, top: 0.06 },
	narrow: { scale: 1.2, left: -0.07, top: 0.05 },
} as const;

export const CURVE = {
	bend: 0.12,
	narrowing: 0.14,
} as const;

export const SHADE = {
	landNear: 0.66,
	landFar: 0.3,
	focusX: 0.55,
	focusY: 0.55,
	focusReach: 0.66,
	coastline: 0.5,
	sideFade: 0.12,
	topFade: 0.26,
	bottomFade: 0.1,
	horizonDim: 0.3,
	graticule: 0.12,
	graticuleWidth: 0.45,
	graticuleLongitudeStep: 30,
	graticuleLatitudeStep: 20,
	graticuleDash: 3,
} as const;

export const SHIMMER = {
	amount: 0.07,
	frequencyX: 0.011,
	frequencyY: 0.017,
	speedX: 0.22,
	speedY: 0.15,
} as const;

export const MACHINE = {
	cells: 2,
	level: 1,
} as const;

export const LIGHT = {
	ember: 0.2,
	dim: 0.4,
	accent: 0.6,
	bright: 0.8,
	white: 1,
} as const;

export const EVENT = {
	period: 6.4,
	appear: 0.4,
	searchAt: 0.6,
	search: 1.4,
	ringCells: 2.5,
	ringFade: 0.45,
	pulseEvery: 1,
	pulseCells: 5,
	beam: 0.8,
	packet: 0.85,
	packetCells: 2,
	arcLift: 0.22,
	fadeAt: 4.6,
	fade: 0.7,
	glowRadius: 16,
	glow: 0.3,
	onlineReach: 30,
	online: 1.2,
} as const;

export const STILL_SECONDS = 3.5;

export const MACHINES: readonly GeoPoint[] = [
	[-122.3, 47.6],
	[-118.2, 34.1],
	[-96.8, 32.8],
	[-74, 40.7],
	[-99.1, 19.4],
	[-46.6, -23.5],
	[-58.4, -34.6],
	[-70.7, -33.4],
	[-0.1, 51.5],
	[8.7, 50.1],
	[18, 59.3],
	[-3.7, 40.4],
	[3.4, 6.5],
	[36.8, -1.3],
	[28, -26.2],
	[31.2, 30],
	[55.3, 25.2],
	[72.9, 19.1],
	[103.8, 1.35],
	[114.2, 22.3],
	[127, 37.6],
	[139.7, 35.7],
	[151.2, -33.9],
	[145, -37.8],
];

export const REQUESTS: readonly GeoPoint[] = [
	[60, 64],
	[-65, -3],
	[100, 62],
	[128, -18],
	[72, 50],
];

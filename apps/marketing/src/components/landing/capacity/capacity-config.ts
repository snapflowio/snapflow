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
	landNear: 0.5,
	landFar: 0.2,
	focusX: 0.55,
	focusY: 0.55,
	focusReach: 0.62,
	coastline: 0.5,
	sideFade: 0.14,
	topFade: 0.3,
	bottomFade: 0.12,
	horizonDim: 0.4,
	graticule: 0.16,
	graticuleWidth: 0.45,
	graticuleLongitudeStep: 30,
	graticuleLatitudeStep: 20,
	graticuleDash: 3,
} as const;

export const SHIMMER = {
	amount: 0.08,
	frequencyX: 0.011,
	frequencyY: 0.017,
	speedX: 0.22,
	speedY: 0.15,
} as const;

export const MACHINE = {
	half: 1.6,
	softness: 1.2,
	amount: 0.55,
} as const;

export const ONLINE = {
	every: 1.9,
	stride: 17,
	rise: 0.5,
	fall: 2.6,
	glowRadius: 9,
	glow: 0.42,
	ringReach: 22,
	ringWidth: 2.2,
	ring: 0.32,
	point: 0.7,
} as const;

export const REQUEST = {
	period: 7.2,
	arrive: 0.5,
	spreadAt: 0.6,
	speed: 70,
	overshoot: 1.6,
	ringWidth: 5,
	ring: 0.5,
	beam: 0.9,
	beamWidth: 1.4,
	beamAmount: 0.62,
	leaveAt: 5.9,
	leave: 0.9,
	pointRadius: 2.2,
	pointAmount: 1.6,
	haloRadius: 14,
	halo: 0.4,
	lockRadius: 14,
	lock: 0.5,
	lockPoint: 0.8,
	pulseSpeed: 2.4,
	pulseDepth: 0.2,
} as const;

export const STILL_SECONDS = 3.9;

export const MACHINES: readonly GeoPoint[] = [
	[-122.3, 47.6],
	[-122.4, 37.8],
	[-118.2, 34.1],
	[-104.9, 39.7],
	[-96.8, 32.8],
	[-87.6, 41.9],
	[-79.4, 43.7],
	[-74, 40.7],
	[-84.4, 33.7],
	[-73.6, 45.5],
	[-99.1, 19.4],
	[-80.2, 25.8],
	[-74.1, 4.7],
	[-77, -12],
	[-46.6, -23.5],
	[-58.4, -34.6],
	[-70.7, -33.4],
	[-0.1, 51.5],
	[2.35, 48.9],
	[4.9, 52.4],
	[8.7, 50.1],
	[18, 59.3],
	[-3.7, 40.4],
	[9.2, 45.5],
	[21, 52.2],
	[24.9, 60.2],
	[3.4, 6.5],
	[36.8, -1.3],
	[28, -26.2],
	[31.2, 30],
	[55.3, 25.2],
	[72.9, 19.1],
	[77.6, 13],
	[77.2, 28.6],
	[103.8, 1.35],
	[106.8, -6.2],
	[100.5, 13.8],
	[114.2, 22.3],
	[127, 37.6],
	[139.7, 35.7],
	[135.5, 34.7],
	[121.5, 25],
	[151.2, -33.9],
	[145, -37.8],
	[174.8, -36.8],
	[115.9, -32],
];

export const REQUESTS: readonly GeoPoint[] = [
	[-97.1, 49.9],
	[30.5, 50.4],
	[-47.9, -15.8],
	[116.4, 39.9],
	[-7.6, 33.6],
	[130.8, -12.5],
	[18.4, -33.9],
	[76.9, 43.2],
	[-21.9, 64.1],
	[38.7, 9],
];

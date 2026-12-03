/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const HOST_PART = {
	field: 'field',
} as const;

export const HOST_FRAME_RATE = 30;

export const STILL_SECONDS = 4.5;

export const HOST_TONES = [
	'--bg',
	'--surface-1',
	'--surface-5',
	'--surface-7',
	'--text-disabled',
	'--text-tertiary',
] as const;

export const RENDER = {
	supersample: 2,
	glow: 0.8,
	glowRadius: 2.4,
	fade: [0.16, 0.16, 0.18, 0.24],
} as const;

export const CAMERA = {
	fov: 28,
	near: 0.1,
	far: 100,
	pitch: 0.62,
	lookHeight: 0.25,
	widthShare: 0.8,
	minimumHalfHeight: 2.5,
	heightShare: 0.82,
} as const;

export const KEY_LIGHT = [-0.5, 0.75, 0.45] as const;

export const HOST = {
	columns: 3,
	rows: 2,
	cell: 1.5,
	gap: 0.62,
	slabHeight: 0.42,
	slabRadius: 0.08,
	plinthInset: 0.5,
	plinthHeight: 0.5,
	plinthRadius: 0.06,
	yaw: -0.32,
	yawSwing: 0.12,
	yawSpeed: 0.035,
	extentShare: 0.56,
} as const;

export const SLAB = {
	base: 0.09,
	diffuse: 0.3,
	grid: 0.07,
	gridDivisions: 6,
	gridAbove: -0.01,
} as const;

export const PLINTH = {
	base: 0.05,
	diffuse: 0.12,
} as const;

export const FLOOR = {
	size: 40,
	base: 0.09,
	grid: 0.08,
	gridStep: 0.8,
	fadeRadius: 8.5,
	drop: 0.05,
} as const;

export const SHELL = {
	radius: 0.14,
	segments: 6,
	lift: 0.02,
	ambient: 0.004,
	fresnel: 0.4,
	sheen: 0.05,
	edge: 0.5,
	back: 0.5,
	ringSpeed: 1.6,
	ringWidth: 0.16,
	coreRadius: 0.22,
} as const;

export const GUEST = {
	size: 0.52,
	radius: 0.09,
	segments: 4,
	low: 0.32,
	high: 0.54,
	light: 0.84,
	strip: [0.75, 0.6, 0.1],
	bob: 0.07,
	bobSpeed: 0.5,
	spin: 0.12,
	seedStep: 1.7,
	tilt: 0.5,
	roll: 0.3,
} as const;

export const PROBE = {
	everySeconds: 3.2,
	order: [4, 0, 5, 2, 1, 3],
	directions: [
		[1, 0],
		[0, 1],
		[-1, 0],
		[0, 1],
		[1, 0],
		[-1, 0],
	],
	size: 0.06,
	light: 1.4,
	start: 0.3,
	inset: 0.02,
	arc: 0.05,
	travelSeconds: 0.7,
	rippleSeconds: 2.2,
	rippleRate: 0.6,
	flash: 0.14,
	flashAt: 0.1,
	flashWidth: 0.25,
} as const;

export const DUST = {
	count: 40,
	size: 0.024,
	level: 0.5,
	diffuse: 0.25,
	spreadWidth: 0.75,
	spreadDepth: 0.9,
	floor: 0.3,
	height: 2.8,
	rise: 0.6,
	speed: 0.03,
	speedRange: 0.05,
	sway: 0.2,
	swaySpeed: 0.1,
} as const;

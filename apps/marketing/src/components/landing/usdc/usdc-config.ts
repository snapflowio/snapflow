/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const STREAM_PART = {
	field: 'field',
} as const;

export const STREAM_FRAME_RATE = 30;

export const STILL_SECONDS = 14;

export const STREAM_TONES = [
	'--bg',
	'--surface-1',
	'--surface-5',
	'--surface-7',
	'--text-disabled',
	'--text-tertiary',
] as const;

export const RENDER = {
	supersample: 2,
	glow: 0.95,
	glowRadius: 2.6,
	fade: [0.12, 0.28, 0.34, 0.34],
} as const;

export const CAMERA = {
	fov: 30,
	distance: 16,
	near: 0.1,
	far: 100,
} as const;

export const STREAM = {
	wideAbove: 1.2,
	wide: {
		start: [-0.26, 1.5],
		end: [1.4, -1.4],
		radius: 0.135,
	},
	narrow: {
		start: [-1.3, 1.15],
		end: [1.3, -1.25],
		radius: 0.17,
	},
	spacing: 1.75,
	minimumCoins: 5,
	loopSeconds: 54,
	depth: 0.55,
	sway: 0.1,
	swaySpeed: 0.21,
	twist: 1.9,
	rock: 0.3,
	rockSpeed: 0.17,
	spinSpeed: 0.06,
	dimBase: 0.94,
	dimDepth: 7,
} as const;

export const WAVE = {
	periodSeconds: 10,
	span: 1,
	flipShare: 0.32,
} as const;

export const COIN = {
	halfThickness: 0.2,
	bevel: 0.11,
	bevelSteps: 7,
	ring: [0.72, 0.8],
	ringHeight: 0.03,
	ringSteps: 8,
	segments: 64,
	markSize: 256,
	markBlur: 9,
	markFontSize: 170,
	markOffset: 8,
	markDepth: 0.6,
	faceLow: 0.28,
	faceHigh: 0.44,
	key: [-0.5, 0.7, 0.55],
	strip: [0.75, 0.62, 0.1],
} as const;

export const BACKDROP = {
	depth: -6,
	overscan: 1.1,
} as const;

export const FLOOR = {
	tanHalf: 0.36,
	horizon: 0.4,
	height: 3,
	tile: 0.3,
	tileHalf: 0.34,
	cover: 0.46,
	detailFrom: 0.3,
	detailTo: 0.75,
	base: 0.48,
	lit: 0.4,
	litShare: 0.84,
	pulseRate: 0.22,
	fog: 0.03,
	horizonSoft: 0.05,
	drift: 0.06,
	copyFrom: -0.15,
	copyTo: 0.5,
	copyRest: 0.08,
} as const;

export const SPILL = {
	maxCoins: 16,
	drop: 0.55,
	reach: 1.25,
	squash: 0.3,
	ring: 0.72,
	ringWidth: 0.3,
	core: 0.25,
	cutoff: 2,
	gain: 0.42,
	minimumFacing: 0.25,
} as const;

export const LENS = {
	refract: 0.1,
	magnify: 0.35,
	faceKeep: 0.5,
	seen: 1.6,
	lookDown: 0.45,
} as const;

export const DUST = {
	count: 70,
	size: 0.03,
	level: 0.55,
	diffuse: 0.25,
	nearest: 1,
	depthRange: 5,
	drift: 0.75,
	overshoot: 2,
	reach: 2.8,
} as const;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const FIELD_PART = {
	field: 'field',
} as const;

export const FIELD_FRAME_RATE = 30;

export const STILL_SECONDS = 9;

export const FIELD_TONES = [
	'--bg',
	'--surface-1',
	'--surface-5',
	'--surface-7',
	'--text-disabled',
	'--text-tertiary',
] as const;

export const RENDER = {
	supersample: 2,
	glow: 0.75,
	glowRadius: 2.2,
	fade: [0.12, 0.12, 0.22, 0.32],
} as const;

export const CAMERA = {
	fov: 26,
	near: 0.1,
	far: 120,
	wideAbove: 2,
	wide: { halfWidth: 9.6, pitch: 0.5 },
	narrow: { halfWidth: 5.4, pitch: 0.56 },
	minimumHalfHeight: 4.4,
	pullBack: 0.6,
	look: [0, 0.7, -1.2],
} as const;

export const KEY_LIGHT = [-0.45, 0.75, 0.95] as const;

export const FIELD = {
	columns: 17,
	rows: 7,
	pitch: 1.05,
	offsetX: -1.6,
	frontZ: 1.8,
	half: [0.36, 0.24, 0.36],
	tallChance: 0.3,
	tallScale: 1.6,
	depthFalloff: 0.16,
	floorSize: 90,
} as const;

export const ACTIVITY = {
	period: 16,
	periodRange: 18,
	busyChance: 0.45,
	duty: 0.22,
	dutyRange: 0.2,
	wakeSeconds: 1.4,
} as const;

export const PAYOUT = {
	wide: [7.6, 2.55, -0.6],
	narrow: [3.4, 2.9, -0.4],
	size: 0.62,
	radius: 0.12,
	segments: 4,
	low: 0.36,
	high: 0.6,
	strip: [0.75, 0.6, 0.1],
	light: 0.86,
	arrivalGain: 0.03,
	arrivalCap: 0.24,
	breath: 0.06,
	spin: 0.12,
	bob: 0.05,
	stemRadius: 0.035,
	stemLevel: 0.16,
	stemDiffuse: 0.2,
} as const;

export const BEADS = {
	perMachineWide: 22,
	perMachineNarrow: 10,
	denseCells: 40_000,
	size: 0.032,
	light: 1.2,
	travelSeconds: 6.5,
	riseShare: 0.22,
	riseHeight: 0.7,
	approach: 1.6,
	approachLift: 0.2,
} as const;

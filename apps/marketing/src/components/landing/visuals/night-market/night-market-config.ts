/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DITHER_LIGHT_TOKEN,
	DITHER_RAMP_TOKENS,
} from '@/components/landing/visuals/dither-style';
import type { PaletteEntry } from '../webgl/shader-scene';

export const CAMERA = {
	height: 2.8,
	lateral: 1.8,
	yaw: 0.88,
	pitch: -0.14,
	focalLength: 1.2,
	dollySpeed: 0.45,
	minimumAspect: 1.15,
} as const;

export const STREET = {
	halfWidth: 3.4,
	pitch: 2.4,
	maxCells: 14,
	maxDistance: 34,
	fogNear: 6,
	fogFar: 30,
	cobbleWidth: 0.5,
	cobbleDepth: 0.32,
	cobbleSeam: 0.08,
	cobbleLevel: 0.45,
	curbOffset: 0.25,
	curbLevel: 0.75,
} as const;

export const STALL = {
	emptyChance: 0.12,
	unlistedChance: 0.2,
	minGap: 0.08,
	gapVariation: 0.22,
	minHeight: 2.7,
	maxHeight: 3.7,
	depth: 1.8,
	setbackVariation: 0.35,
	counterTop: 0.95,
	awningHeight: 2.05,
	awningDepth: 0.75,
	awningThickness: 0.06,
	awningDrop: 0.18,
	awningStripes: 7,
	shelfPitch: 0.36,
	goodsColumns: 9,
	goodsChance: 0.55,
	plankPitch: 0.22,
} as const;

export const SIGN = {
	bottomGap: 0.18,
	topGap: 0.22,
	insetX: 0.12,
	columns: 7,
	rows: 2,
	blockChance: 0.6,
	blockGap: 0.16,
} as const;

export const PLATE = {
	left: 0.62,
	right: 0.86,
	bottom: 0.48,
	top: 0.72,
} as const;

export const LISTING = {
	leadDistance: 12,
	jitterDistance: 2.2,
	flickerSeconds: 0.7,
	flickerRate: 18,
	flickerDuty: 0.45,
} as const;

export const STRING_LIGHTS = {
	height: 4.1,
	inset: 0.45,
	sag: 0.38,
	bulbSpacing: 0.6,
	bulbRadius: 0.06,
	wireThickness: 0.012,
	pixelGrowth: 1.4,
} as const;

export const SHADING = {
	front: 1.55,
	side: 0.6,
	roof: 1.9,
	counter: 1.2,
	plank: 0.3,
	interiorDark: 0.25,
	interiorLit: 2.8,
	interiorLift: 1.3,
	goodsDim: 0.9,
	signBoard: 0.85,
	awningLow: 1.1,
	awningHigh: 2.2,
	awningLitLift: 1.5,
	awningUnderside: 0.7,
	rimLift: 0.5,
	rimWidth: 0.04,
	plateDark: 1.9,
	wire: 1.2,
	bulbDark: 2,
	far: 0,
	maxLevel: 4.6,
} as const;

export const POOL = {
	reachAlong: 0.45,
	reachAcross: 1.2,
	offset: 0.7,
	strength: 1.4,
} as const;

export const SKY = {
	hazeFalloff: 9,
	hazeStrength: 0.22,
} as const;

export const VIGNETTE = {
	centerY: 0.5,
	radiusX: 0.78,
	radiusY: 0.86,
	inner: 0.62,
	noiseScale: 2.4,
	noiseAmount: 0.1,
	guard: 0.04,
} as const;

export const STILL_FRAME_SECONDS = 41;

const PAGE_BACKGROUND_TOKEN = '--bg';

const [, NIGHT, NIGHT_BRIGHT, BRAND, BRAND_BRIGHT, PAPER] = DITHER_RAMP_TOKENS;

export const NIGHT_MARKET_PALETTE = [
	['u_ink', PAGE_BACKGROUND_TOKEN],
	['u_night', NIGHT],
	['u_nightBright', NIGHT_BRIGHT],
	['u_brand', BRAND],
	['u_brandBright', BRAND_BRIGHT],
	['u_paper', PAPER],
	['u_light', DITHER_LIGHT_TOKEN],
] as const satisfies readonly PaletteEntry<string>[];

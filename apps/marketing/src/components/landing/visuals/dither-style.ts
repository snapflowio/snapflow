/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DITHER_STYLE = {
	cellSize: 1.5,
	bayerSize: 8,
	edgeLift: 0.6,
	maxInternalPixels: 420_000,
} as const;

export const TONE_CURVE = {
	knee: 3,
	shoulder: 0.5,
} as const;

export const BAYER_QUADRANTS = [
	[0, 2],
	[3, 1],
] as const;
const BAYER_BASE = BAYER_QUADRANTS.length;
const BAYER_QUADRANT_COUNT = BAYER_BASE * BAYER_BASE;

function bayerMatrix(size: number): readonly (readonly number[])[] {
	if (size < BAYER_BASE) return [[0]];
	const half = size / BAYER_BASE;
	const inner = bayerMatrix(half);
	return Array.from({ length: size }, (_, y) =>
		Array.from(
			{ length: size },
			(_, x) =>
				BAYER_QUADRANT_COUNT * (inner[y % half]?.[x % half] ?? 0) +
				(BAYER_QUADRANTS[Math.floor(y / half)]?.[Math.floor(x / half)] ?? 0)
		)
	);
}

export const BAYER_MATRIX = bayerMatrix(DITHER_STYLE.bayerSize);

export const BAYER_LEVELS = DITHER_STYLE.bayerSize * DITHER_STYLE.bayerSize;

export const BAYER_CELL_OFFSET = 1 / (2 * BAYER_LEVELS);

export const BAYER_OCTAVES = Math.log2(DITHER_STYLE.bayerSize);

export const DITHER_TONE_TOKENS = [
	'--dither-0',
	'--dither-1',
	'--dither-2',
	'--dither-3',
	'--dither-4',
	'--dither-5',
] as const;

export const TONE = {
	ink: 0,
	shadow: 1,
	dim: 2,
	mid: 3,
	light: 4,
	paper: 5,
} as const satisfies Record<string, number>;

export const DITHER_ACCENT_TOKEN = '--dither-accent';

export const DITHER_PALETTE = [
	...DITHER_TONE_TOKENS.map(
		(token, index) => [`u_tone${index}`, token] as const
	),
	['u_accent', DITHER_ACCENT_TOKEN],
] as const;

export type DitherPaletteUniform = (typeof DITHER_PALETTE)[number][0];

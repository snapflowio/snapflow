/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DITHER_STYLE = {
	cellSize: 3,
	bayerSize: 4,
	edgeLift: 1.1,
} as const;

export const BAYER_QUADRANTS = [
	[0, 2],
	[3, 1],
] as const;

const BAYER_LEVELS = DITHER_STYLE.bayerSize * DITHER_STYLE.bayerSize;

export const BAYER_CELL_OFFSET = 1 / (2 * BAYER_LEVELS);

export const BAYER_OCTAVES = Math.log2(DITHER_STYLE.bayerSize);

export const TONE = {
	ink: 0,
	shadow: 1,
	dim: 2,
	mid: 3,
	light: 4,
	paper: 5,
} as const satisfies Record<string, number>;

export const ENVIRONMENT_TONE_TOKENS = [
	'--dither-0',
	'--dither-1',
	'--dither-2',
	'--dither-3',
	'--dither-4',
	'--dither-5',
] as const;

export const SIGNAL_TONE_TOKENS = [
	'--dither-0',
	'--signal-1',
	'--signal-2',
	'--signal-3',
	'--signal-4',
	'--dither-5',
] as const;

export const ENVIRONMENT_UNIFORM = 'u_tone';
export const SIGNAL_UNIFORM = 'u_signal';

export const DITHER_PALETTE = [
	...ENVIRONMENT_TONE_TOKENS.map(
		(token, index) => [`${ENVIRONMENT_UNIFORM}${index}`, token] as const
	),
	...SIGNAL_TONE_TOKENS.map(
		(token, index) => [`${SIGNAL_UNIFORM}${index}`, token] as const
	),
];

export type DitherPaletteUniform = (typeof DITHER_PALETTE)[number][0];

export const SIGNAL_MASK_PHASE = 0.5;

export const ORGANIC_NOISE = {
	x: 0.06711056,
	y: 0.00583715,
	scale: 52.9829189,
} as const;

export const POWER_ON = {
	emphasisSpans: 4,
	visibleRatio: 0.3,
	lumaWeights: [0.2126, 0.7152, 0.0722],
	lumaGain: 1.15,
	chromaGain: 1.8,
	spread: 0.35,
} as const;

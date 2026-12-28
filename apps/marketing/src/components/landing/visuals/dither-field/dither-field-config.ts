/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DITHER_FIELD = {
	scale: 1.6,
	octaves: 4,
	gain: 0.5,
	lacunarity: 2.0,
	warp: 0.9,
	drift: 0.035,
	flow: 0.06,
	floorLevel: 0.1,
	peakLevel: 2.9,
	contrast: 1.35,
	edgeFalloff: 0.55,
	stillFrameSeconds: 18,
} as const;

export const DITHER_FIELD_TONES = [
	['u_field0', '--bg'],
	['u_field1', '--surface-1'],
	['u_field2', '--surface-3'],
	['u_field3', '--surface-5'],
] as const;

export const ditherFieldUniformNames = DITHER_FIELD_TONES.map(
	([uniform]) => uniform
);

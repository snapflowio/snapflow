/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PLANET = {
	wideRadiusOfWidth: 0.34,
	narrowRadiusOfWidth: 0.52,
	narrowBreakpoint: 769,
	tilt: 0.2,
	facingLongitude: -35,
	rotationSpeed: 0.012,
	stillFrameSeconds: 0,
} as const;

export const SHADING = {
	ocean: 0.7,
	oceanLight: 0.8,
	land: 2.2,
	landLight: 1.7,
	landNight: 1.2,
	oceanNight: 0.3,
	terminatorWidth: 0.45,
	terminatorOffset: 0.12,
	lightX: -0.55,
	lightY: 0.65,
	lightZ: 0.6,
	rimStart: 0.92,
	coastline: 0.5,
} as const;

export const SITES = {
	gridDegrees: 7,
	chance: 0.62,
	radiusDegrees: 1.1,
	level: 4.2,
} as const;

export const BEACON = {
	latitude: 48,
	longitude: 9,
	radiusDegrees: 1.6,
	ringSeconds: 4.5,
	ringReachDegrees: 9,
	ringWidthDegrees: 0.7,
	ringStrength: 0.8,
} as const;

export const HALO = {
	falloff: 5,
	strength: 0.55,
	topFade: 0.25,
} as const;

export const BLEND = {
	sideFade: 0.16,
	planetSideFade: 0.06,
	noiseScale: 3,
	noiseAmount: 0.04,
} as const;

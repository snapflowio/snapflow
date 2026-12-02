/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const FIELD = {
	horizon: 1.02,
	focalLength: 1.05,
	minSpan: 1.4,
	cameraHeight: 3.4,
	maxSteps: 40,
	maxDistance: 24,
	firstRow: 3,
	aisleEvery: 3,
	emptyChance: 0.42,
	halfWidth: 0.3,
	halfDepth: 0.36,
	towerChance: 0.97,
	fogNear: 5,
	fogFar: 21,
} as const;

export const RACK = {
	unitPitch: 0.15,
	minUnits: 3,
	maxUnits: 5,
	towerUnits: 3,
	unitSeam: 0.12,
	unitSeamDim: 0.35,
	ventLeft: -0.72,
	ventRight: 0.2,
	ventBottom: 0.4,
	ventTop: 0.62,
	ventCount: 5,
	ventDuty: 0.45,
	ventDim: 0.4,
	bevelEdge: 0.9,
	bevelTop: 0.03,
	panelColumns: 2,
	panelRows: 3,
	panelSeam: 0.07,
	panelDim: 0.3,
	panelSeamLift: 0.3,
	detailNear: 7,
	detailFar: 13,
} as const;

export const SHADING = {
	top: 3.3,
	front: 2.05,
	side: 1.35,
	heightGain: 0.3,
	far: 0,
	outline: 0.05,
	outlineEdge: 0.86,
} as const;

export const LEDS = {
	left: 0.42,
	right: 0.66,
	bottom: 0.38,
	top: 0.64,
	offDim: 0.6,
	rate: 0.2,
	onChance: 0.9,
	maxDistance: 11,
	level: 3.4,
} as const;

export const PLACEMENT = {
	pickSeconds: 9,
	pickSpanX: 2,
	pickNearRow: 5,
	pickRows: 3,
	pickAttempts: 8,
	fadeIn: 0.18,
	fadeOut: 0.82,
	beamRadius: 0.05,
	beamHeight: 1.6,
	poolStrength: 0.55,
	poolFalloff: 2,
	topGlow: 0.3,
	stillFramePicks: 3.5,
} as const;

export const GROUND = {
	gridWidth: 0.03,
	gridLevel: 0.22,
	hazeFalloff: 16,
	hazeStrength: 0.1,
} as const;

export const VIGNETTE = {
	centerY: 0.5,
	radiusX: 0.56,
	radiusY: 0.66,
	inner: 0.32,
	noiseScale: 2.2,
	noiseAmount: 0.1,
	guard: 0.04,
} as const;

export const STILL_FRAME_SECONDS =
	PLACEMENT.pickSeconds * PLACEMENT.stillFramePicks;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const FIELD = {
	scale: 1.3,
	detailScale: 4.2,
	detailWeight: 0.3,
	drift: 0.025,
	gain: 0.62,
	lift: -0.08,
	levels: 2,
} as const;

export const PROBE = {
	radiusCells: 64,
	ringWidth: 0.08,
	ringDensity: 2.2,
	ringSpeed: 0.55,
	lensGain: 0.85,
	ringGain: 1.8,
	followRate: 7,
	strengthRate: 3,
	idleSeconds: 2.5,
	autopilotStrength: 0.75,
	autopilotSpeedX: 0.11,
	autopilotSpeedY: 0.17,
	autopilotCenterX: 0.68,
	autopilotCenterY: 0.42,
	autopilotSpanX: 0.22,
	autopilotSpanY: 0.26,
	maxFrameSeconds: 0.1,
} as const;

export const CLEAR_ZONE = {
	selector: '[data-scene-heading]',
	padding: 1.08,
	softness: 0.35,
} as const;

export const STILL_FRAME_SECONDS = 9;

export const PROBE_FIELD_PALETTE = [
	['u_base', '--brand-accent'],
	['u_shade', '--accent-fill'],
	['u_glint', '--dither-4'],
] as const;

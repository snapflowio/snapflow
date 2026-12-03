/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const FIELD = {
	scale: 1.6,
	detailScale: 3.4,
	detailWeight: 0.35,
	drift: 0.035,
	crossDrift: 0.6,
	gain: 0.78,
	lift: 0.2,
	floorFade: 0.55,
	floorStrength: 0.45,
	levels: 3,
	toneShift: 1,
} as const;

export const STILL_FRAME_SECONDS = 4;

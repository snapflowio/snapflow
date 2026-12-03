/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MotionDuration = {
	Quick: '--motion-quick',
	Standard: '--motion-standard',
	Emphasis: '--motion-emphasis',
	Page: '--motion-page',
} as const;

export type MotionDuration =
	(typeof MotionDuration)[keyof typeof MotionDuration];

export const MotionEasing = {
	Out: '--ease-out',
	Standard: '--ease-standard',
	Enter: '--ease-enter',
	Exit: '--ease-exit',
} as const;

export type MotionEasing = (typeof MotionEasing)[keyof typeof MotionEasing];

export type BezierCurve = [number, number, number, number];

const MILLISECONDS_PER_SECOND = 1000;
const BEZIER_POINTS = 4;
const CUBIC_BEZIER_PATTERN = /cubic-bezier\(([^)]+)\)/;

function readToken(token: string) {
	return getComputedStyle(document.documentElement)
		.getPropertyValue(token)
		.trim();
}

export function readMotionSeconds(token: MotionDuration) {
	const milliseconds = Number.parseFloat(readToken(token));
	return Number.isFinite(milliseconds)
		? milliseconds / MILLISECONDS_PER_SECOND
		: null;
}

export function readMotionEasing(token: MotionEasing): BezierCurve | null {
	const points = CUBIC_BEZIER_PATTERN.exec(readToken(token))?.[1]
		?.split(',')
		.map((point) => Number.parseFloat(point));
	if (points?.length !== BEZIER_POINTS || points.some(Number.isNaN)) {
		return null;
	}
	const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = points;
	return [x1, y1, x2, y2];
}

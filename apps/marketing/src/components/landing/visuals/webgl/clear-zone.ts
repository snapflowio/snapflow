/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const HALF = 0.5;
const CLEAR_ZONE_COMPONENTS = 4;

export function measureClearZone(
	canvas: HTMLCanvasElement,
	selector: string,
	padding: number
) {
	const target = canvas.closest('section')?.querySelector(selector);
	const field = canvas.getBoundingClientRect();
	if (!target || field.width <= 0 || field.height <= 0) {
		return new Float32Array(CLEAR_ZONE_COMPONENTS);
	}
	const text = target.getBoundingClientRect();
	return new Float32Array([
		(text.left + text.width * HALF - field.left) / field.width,
		1 - (text.top + text.height * HALF - field.top) / field.height,
		((text.width * HALF) / field.width) * padding,
		((text.height * HALF) / field.height) * padding,
	]);
}

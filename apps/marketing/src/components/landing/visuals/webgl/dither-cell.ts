/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DITHER_STYLE } from '@/components/landing/visuals/dither-style';

const MINIMUM_CELL_DEVICE_PIXELS = 1;
const DEFAULT_PIXEL_RATIO = 1;

export type DitherCell = {
	devicePixels: number;
	cssPixels: number;
};

export function ditherCell(
	cssWidth: number,
	cssHeight: number,
	multiple = 1
): DitherCell {
	const pixelRatio = window.devicePixelRatio || DEFAULT_PIXEL_RATIO;
	let devicePixels = Math.max(
		MINIMUM_CELL_DEVICE_PIXELS,
		Math.round(DITHER_STYLE.cellSize * pixelRatio)
	);
	const internalPixels = (cell: number) =>
		Math.ceil((cssWidth * pixelRatio) / cell) *
		Math.ceil((cssHeight * pixelRatio) / cell);
	while (internalPixels(devicePixels) > DITHER_STYLE.maxInternalPixels) {
		devicePixels += 1;
	}
	const scaled = devicePixels * multiple;
	return { devicePixels: scaled, cssPixels: scaled / pixelRatio };
}

export function cellPixelRatio(cssWidth: number, cssHeight: number) {
	const pixelRatio = window.devicePixelRatio || DEFAULT_PIXEL_RATIO;
	return pixelRatio / ditherCell(cssWidth, cssHeight).devicePixels;
}

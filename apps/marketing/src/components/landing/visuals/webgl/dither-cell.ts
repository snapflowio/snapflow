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

function devicePixelRatio() {
	return window.devicePixelRatio || DEFAULT_PIXEL_RATIO;
}

function cellDevicePixels(pixelRatio: number, growth = 1) {
	return Math.max(
		MINIMUM_CELL_DEVICE_PIXELS,
		Math.round(DITHER_STYLE.cellSize * pixelRatio * growth)
	);
}

export function ditherCell(multiple = 1) {
	const pixelRatio = devicePixelRatio();
	const devicePixels = cellDevicePixels(pixelRatio) * multiple;
	return { devicePixels, cssPixels: devicePixels / pixelRatio };
}

export function cellPixelRatio(growth = 1) {
	const pixelRatio = devicePixelRatio();
	return pixelRatio / cellDevicePixels(pixelRatio, growth);
}

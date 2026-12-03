/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Color, SRGBColorSpace, Vector3 } from 'three';
import {
	DITHER_PALETTE,
	type DitherPaletteUniform,
} from '@/components/landing/visuals/dither-style';

function readToken(styles: CSSStyleDeclaration, token: string) {
	const value = styles.getPropertyValue(token).trim();
	if (!value) {
		throw new Error(`The dithered mesh needs ${token} in global.css`);
	}
	const color = new Color().setStyle(value);
	const srgb = new Color();
	color.getRGB(srgb, SRGBColorSpace);
	return new Vector3(srgb.r, srgb.g, srgb.b);
}

export function readDitherPalette() {
	const styles = getComputedStyle(document.documentElement);
	return new Map<DitherPaletteUniform, Vector3>(
		DITHER_PALETTE.map(([uniform, token]) => [
			uniform,
			readToken(styles, token),
		])
	);
}

export type DitherPalette = ReturnType<typeof readDitherPalette>;

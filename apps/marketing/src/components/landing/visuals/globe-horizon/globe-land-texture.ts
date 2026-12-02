/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GLOBE_LAND_MASK } from '@/data/globe-land-mask';

const LAND_VALUE = 255;
const BITS_PER_BYTE = 8;

function decodeLandMask() {
	const packed = Uint8Array.from(atob(GLOBE_LAND_MASK.bits), (character) =>
		character.charCodeAt(0)
	);
	const mask = new Uint8Array(GLOBE_LAND_MASK.width * GLOBE_LAND_MASK.height);
	for (let index = 0; index < mask.length; index += 1) {
		const byte = packed[Math.floor(index / BITS_PER_BYTE)] ?? 0;
		if (byte & (1 << (index % BITS_PER_BYTE))) mask[index] = LAND_VALUE;
	}
	return mask;
}

export function uploadLandMask(gl: WebGLRenderingContext) {
	const texture = gl.createTexture();
	if (!texture) return null;
	gl.activeTexture(gl.TEXTURE0);
	gl.bindTexture(gl.TEXTURE_2D, texture);
	gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
	gl.texImage2D(
		gl.TEXTURE_2D,
		0,
		gl.LUMINANCE,
		GLOBE_LAND_MASK.width,
		GLOBE_LAND_MASK.height,
		0,
		gl.LUMINANCE,
		gl.UNSIGNED_BYTE,
		decodeLandMask()
	);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return texture;
}

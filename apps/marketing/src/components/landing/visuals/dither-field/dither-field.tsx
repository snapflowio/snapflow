/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { readCssColor } from '../webgl/fullscreen-program';
import { ShaderBackdrop } from '../webgl/shader-backdrop';
import { createShaderScene } from '../webgl/shader-scene';
import {
	DITHER_FIELD,
	DITHER_FIELD_TONES,
	ditherFieldUniformNames,
} from './dither-field-config';
import { ditherFieldFragmentShader } from './dither-field-shader';

function createDitherFieldScene(canvas: HTMLCanvasElement) {
	const tones = DITHER_FIELD_TONES.map(
		([uniform, customProperty]) =>
			[uniform, readCssColor(customProperty, canvas)] as const
	);
	return createShaderScene({
		canvas,
		fragmentShader: ditherFieldFragmentShader,
		uniformNames: ditherFieldUniformNames,
		onResize: (_size, program) => {
			for (const [uniform, color] of tones) {
				if (color) program.uniform3fv(uniform, color);
			}
		},
	});
}

export function DitherField() {
	return (
		<ShaderBackdrop
			className="pointer-events-none absolute inset-0 overflow-hidden bg-bg"
			stillSeconds={DITHER_FIELD.stillFrameSeconds}
			createScene={createDitherFieldScene}
		/>
	);
}

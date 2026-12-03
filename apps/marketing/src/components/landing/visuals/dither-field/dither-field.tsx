/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';
import { loadGateState } from '@/lib/load-gate';
import { readCssColor } from '../webgl/fullscreen-program';
import { startShaderScene } from '../webgl/shader-scene';
import {
	DITHER_FIELD,
	DITHER_FIELD_TONES,
	ditherFieldUniformNames,
} from './dither-field-config';
import { ditherFieldFragmentShader } from './dither-field-shader';

export function DitherField() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [webglUnavailable, setWebglUnavailable] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const reducedMotion = usePrefersReducedMotion();

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const tones = DITHER_FIELD_TONES.map(
			([uniform, customProperty]) =>
				[uniform, readCssColor(customProperty)] as const
		);
		const scene = startShaderScene({
			canvas,
			fragmentShader: ditherFieldFragmentShader,
			uniformNames: ditherFieldUniformNames,
			stillFrameSeconds: reducedMotion ? DITHER_FIELD.stillFrameSeconds : null,
			onResize: (_size, program) => {
				for (const [uniform, color] of tones) {
					if (color) program.uniform3fv(uniform, color);
				}
			},
			onFirstFrame: () => setDrawn(true),
		});
		if (!scene) {
			setWebglUnavailable(true);
			return;
		}
		return () => scene.dispose();
	}, [reducedMotion]);

	return (
		<div
			className="pointer-events-none absolute inset-0 overflow-hidden bg-bg"
			aria-hidden="true"
			data-load-gate={loadGateState(drawn || webglUnavailable)}
		>
			{webglUnavailable ? null : (
				<canvas
					ref={canvasRef}
					className="absolute inset-0 size-full [image-rendering:pixelated]"
				/>
			)}
		</div>
	);
}

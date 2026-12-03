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
import { startShaderScene } from '../webgl/shader-scene';
import { PLANET } from './globe-horizon-config';
import {
	globeHorizonFragmentShader,
	globeHorizonUniformNames,
} from './globe-horizon-shader';
import { uploadLandMask } from './globe-land-texture';

const RADIANS_PER_DEGREE = Math.PI / 180;
const QUARTER_TURN_DEGREES = 90;
const START_ROTATION =
	-(PLANET.facingLongitude + QUARTER_TURN_DEGREES) * RADIANS_PER_DEGREE;

function radiusOfWidth() {
	return window.innerWidth < PLANET.narrowBreakpoint
		? PLANET.narrowRadiusOfWidth
		: PLANET.wideRadiusOfWidth;
}

export function GlobeHorizon() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [webglUnavailable, setWebglUnavailable] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const reducedMotion = usePrefersReducedMotion();

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const scene = startShaderScene({
			canvas,
			fragmentShader: globeHorizonFragmentShader,
			uniformNames: globeHorizonUniformNames,
			stillFrameSeconds: reducedMotion ? PLANET.stillFrameSeconds : null,
			setup: (gl) => {
				const texture = uploadLandMask(gl);
				return texture ? () => gl.deleteTexture(texture) : null;
			},
			onResize: (size, program) =>
				program.uniform1f('u_radius', size.width * radiusOfWidth()),
			onFrame: (seconds, program) =>
				program.uniform1f(
					'u_rotation',
					START_ROTATION + seconds * PLANET.rotationSpeed
				),
			onFirstFrame: () => setDrawn(true),
		});
		if (!scene) {
			setWebglUnavailable(true);
			return;
		}
		return scene.dispose;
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
					className="absolute bottom-0 left-0 [image-rendering:pixelated]"
				/>
			)}
		</div>
	);
}

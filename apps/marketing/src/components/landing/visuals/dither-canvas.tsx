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
import { DITHER_STYLE } from './dither-style';
import { type PaletteEntry, startShaderScene } from './webgl/shader-scene';

type DitherCanvasProps<PaletteName extends string> = {
	fragmentShader: string;
	palette: readonly PaletteEntry<PaletteName>[];
	stillFrameSeconds: number;
};

export function DitherCanvas<PaletteName extends string>({
	fragmentShader,
	palette,
	stillFrameSeconds,
}: DitherCanvasProps<PaletteName>) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [webglUnavailable, setWebglUnavailable] = useState(false);
	const [drawn, setDrawn] = useState(false);
	const reducedMotion = usePrefersReducedMotion();

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const scene = startShaderScene({
			canvas,
			fragmentShader,
			palette,
			onFirstFrame: () => setDrawn(true),
			cellSize: DITHER_STYLE.cellSize,
			stillFrameSeconds: reducedMotion ? stillFrameSeconds : null,
		});
		if (!scene) {
			setWebglUnavailable(true);
			return;
		}
		return scene.dispose;
	}, [fragmentShader, palette, stillFrameSeconds, reducedMotion]);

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

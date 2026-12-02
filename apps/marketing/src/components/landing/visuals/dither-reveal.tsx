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
import { BAYER_LEVELS, BAYER_MATRIX, DITHER_STYLE } from './dither-style';
import {
	type CanvasSize,
	observeCanvasSize,
	readCssColor,
} from './webgl/fullscreen-program';

const REVEAL = {
	blockCells: 4,
	durationMs: 1100,
	sweepWeight: 0.45,
	visibleRatio: 0.3,
} as const;

const BLOCK_SIZE = DITHER_STYLE.cellSize * REVEAL.blockCells;
const COVER_TOKEN = '--bg';
const OPAQUE = 255;
const TRANSPARENT = 0;
const RGBA = 4;
const ALPHA = 3;

function thresholds({ width, height }: CanvasSize) {
	const values = new Float32Array(width * height);
	const lastRow = Math.max(height - 1, 1);
	for (let row = 0; row < height; row += 1) {
		const pattern = BAYER_MATRIX[row % DITHER_STYLE.bayerSize];
		const sweep = (row / lastRow) * REVEAL.sweepWeight;
		for (let column = 0; column < width; column += 1) {
			const rank = pattern[column % DITHER_STYLE.bayerSize] / BAYER_LEVELS;
			values[row * width + column] = sweep + rank * (1 - REVEAL.sweepWeight);
		}
	}
	return values;
}

function runReveal(canvas: HTMLCanvasElement, onFinish: () => void) {
	const context = canvas.getContext('2d');
	const cover = readCssColor(COVER_TOKEN);
	if (!(context && cover)) return null;
	const fill = cover.map((channel) => Math.round(channel * OPAQUE));

	let limits = new Float32Array(0);
	let pixels: ImageData | null = null;
	let progress = 0;
	let startedAt: number | null = null;
	let frame = 0;

	const paint = () => {
		if (!pixels) return;
		for (let index = 0; index < limits.length; index += 1) {
			pixels.data[index * RGBA + ALPHA] =
				progress >= limits[index] ? TRANSPARENT : OPAQUE;
		}
		context.putImageData(pixels, 0, 0);
	};

	const size = observeCanvasSize(canvas, BLOCK_SIZE, (next) => {
		limits = thresholds(next);
		pixels = context.createImageData(next.width, next.height);
		for (let index = 0; index < limits.length; index += 1) {
			pixels.data.set(fill, index * RGBA);
		}
		paint();
	});

	const tick = (now: number) => {
		startedAt ??= now;
		progress = Math.min((now - startedAt) / REVEAL.durationMs, 1);
		paint();
		if (progress < 1) {
			frame = requestAnimationFrame(tick);
			return;
		}
		onFinish();
	};

	const trigger = new IntersectionObserver(
		([entry]) => {
			if (!entry?.isIntersecting) return;
			trigger.disconnect();
			frame = requestAnimationFrame(tick);
		},
		{ threshold: REVEAL.visibleRatio }
	);
	trigger.observe(canvas);

	return () => {
		cancelAnimationFrame(frame);
		trigger.disconnect();
		size.dispose();
	};
}

export function DitherReveal() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const reducedMotion = usePrefersReducedMotion();
	const [finished, setFinished] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || reducedMotion) return;
		const stop = runReveal(canvas, () => setFinished(true));
		if (stop) return stop;
		setFinished(true);
	}, [reducedMotion]);

	if (reducedMotion || finished) return null;
	return (
		<div className="pointer-events-none absolute inset-0" aria-hidden="true">
			<canvas
				ref={canvasRef}
				className="absolute inset-0 size-full [image-rendering:pixelated]"
			/>
		</div>
	);
}

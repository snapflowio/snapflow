/*
 * Adapted from PixelTransition in React Bits (https://github.com/DavidHDev/react-bits).
 * Copyright (c) 2026 David Haz.
 * Licensed under the MIT + Commons Clause License Condition v1.0.
 * The full license text is in apps/marketing/THIRD_PARTY_NOTICES.md.
 */

import { useEffect, useRef, useState } from 'react';
import {
	BAYER_LEVELS,
	BAYER_MATRIX,
	DITHER_STYLE,
} from '@/components/landing/visuals/dither-style';
import {
	type CanvasSize,
	observeCanvasSize,
	readCssColor,
} from '@/components/landing/visuals/webgl/fullscreen-program';
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';

const TRANSITION = {
	cellsPerPixel: 4,
	durationMs: 900,
	revealThreshold: 0.35,
} as const;

const CELL_SIZE = DITHER_STYLE.cellSize * TRANSITION.cellsPerPixel;
const COVER_TOKEN = '--bg';
const CHANNEL_MAX = 255;
const BYTES_PER_PIXEL = 4;
const ALPHA_OFFSET = 3;
const CLEAR = 0;

const HASH = {
	column: 0x27d4eb2d,
	row: 0x165667b1,
	mixFirst: 0x85ebca6b,
	mixSecond: 0xc2b2ae35,
	shiftFirst: 15,
	shiftSecond: 13,
	shiftFinal: 16,
	range: 2 ** 32,
} as const;

function cellNoise(column: number, row: number) {
	let hash = Math.imul(column + 1, HASH.column) ^ Math.imul(row + 1, HASH.row);
	hash = Math.imul(hash ^ (hash >>> HASH.shiftFirst), HASH.mixFirst);
	hash = Math.imul(hash ^ (hash >>> HASH.shiftSecond), HASH.mixSecond);
	return ((hash ^ (hash >>> HASH.shiftFinal)) >>> 0) / HASH.range;
}

function revealOrder({ width, height }: CanvasSize) {
	const order = new Float32Array(width * height);
	for (let row = 0; row < height; row++) {
		const bayerRow = BAYER_MATRIX[row % DITHER_STYLE.bayerSize];
		for (let column = 0; column < width; column++) {
			const rank = bayerRow[column % DITHER_STYLE.bayerSize];
			order[row * width + column] =
				(rank + cellNoise(column, row)) / BAYER_LEVELS;
		}
	}
	return order;
}

function startTransition(canvas: HTMLCanvasElement, onDone: () => void) {
	const context = canvas.getContext('2d');
	const cover = readCssColor(COVER_TOKEN);
	if (!(context && cover)) return null;
	const coverBytes = cover.map((channel) => Math.round(channel * CHANNEL_MAX));

	let order = new Float32Array(0);
	let image: ImageData | null = null;
	let progress = 0;
	let previous = 0;
	let frame = 0;

	const paint = () => {
		if (!image) return;
		const { data } = image;
		for (let cell = 0; cell < order.length; cell++) {
			data[cell * BYTES_PER_PIXEL + ALPHA_OFFSET] =
				progress > order[cell] ? CLEAR : CHANNEL_MAX;
		}
		context.putImageData(image, 0, 0);
	};

	const size = observeCanvasSize(canvas, CELL_SIZE, (next) => {
		order = revealOrder(next);
		image = context.createImageData(next.width, next.height);
		for (let cell = 0; cell < order.length; cell++) {
			image.data.set(coverBytes, cell * BYTES_PER_PIXEL);
		}
		paint();
	});

	const step = (timestamp: number) => {
		frame = 0;
		if (previous) progress += (timestamp - previous) / TRANSITION.durationMs;
		previous = timestamp;
		paint();
		if (progress >= 1) {
			onDone();
			return;
		}
		frame = requestAnimationFrame(step);
	};

	const visibility = new IntersectionObserver(
		([entry]) => {
			if (entry?.isIntersecting && !frame) {
				previous = 0;
				frame = requestAnimationFrame(step);
			} else if (!entry?.isIntersecting && frame) {
				cancelAnimationFrame(frame);
				frame = 0;
			}
		},
		{ threshold: TRANSITION.revealThreshold }
	);
	visibility.observe(canvas);

	return () => {
		cancelAnimationFrame(frame);
		visibility.disconnect();
		size.dispose();
	};
}

export function PixelTransition() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const reducedMotion = usePrefersReducedMotion();
	const [done, setDone] = useState(false);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || reducedMotion) return;
		const dispose = startTransition(canvas, () => setDone(true));
		if (!dispose) {
			setDone(true);
			return;
		}
		return dispose;
	}, [reducedMotion]);

	if (reducedMotion || done) return null;
	return (
		<div className="pointer-events-none absolute inset-0" aria-hidden="true">
			<canvas
				ref={canvasRef}
				className="absolute inset-0 size-full [image-rendering:pixelated]"
			/>
		</div>
	);
}

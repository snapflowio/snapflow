/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BAYER_CELL_OFFSET,
	BAYER_OCTAVES,
	BAYER_QUADRANTS,
	DITHER_STYLE,
	DITHER_TONE_TOKENS,
} from '@/components/landing/visuals/dither-style';
import { ditherCell } from '@/components/landing/visuals/webgl/dither-cell';
import {
	observeCanvasSize,
	readCssColor,
} from '@/components/landing/visuals/webgl/fullscreen-program';
import { STAGE } from './stage-config';

const STRUCTURE_TONE_TOKENS = [
	'--surface-1',
	'--surface-5',
	'--surface-7',
	'--text-disabled',
	'--text-tertiary',
	'--text-primary',
] as const;

const LEVELS = DITHER_TONE_TOKENS.length - 1;
const COLOR_CHANNEL_MAX = 255;
const RGBA_CHANNELS = 4;
const ALPHA_INDEX = 3;
const MISSING_TONE = [0, 0, 0] as const;
const FALLOFF_REACH = 3;
const SKIP_BELOW = 0.002;
const CENTER = 0.5;

const AMBIENT = {
	columnFrequency: 0.0225,
	columnSpeed: 0.4,
	rowFrequency: 0.0275,
	rowSpeed: 0.3,
	diagonalFrequency: 0.0125,
	diagonalSpeed: 0.2,
	gain: 0.5,
} as const;

const BAYER_SIZE = DITHER_STYLE.bayerSize;
const BAYER_MASK = BAYER_SIZE - 1;
const QUADRANT_MASK = BAYER_QUADRANTS.length - 1;
const QUADRANT_WEIGHT = BAYER_QUADRANTS.length ** 2;

const BAYER_THRESHOLDS = Float32Array.from(
	{ length: BAYER_SIZE * BAYER_SIZE },
	(_, index) => {
		const column = index % BAYER_SIZE;
		const row = Math.floor(index / BAYER_SIZE);
		let threshold = BAYER_CELL_OFFSET;
		for (let octave = 0; octave < BAYER_OCTAVES; octave++) {
			const quadrant =
				BAYER_QUADRANTS[(row >> octave) & QUADRANT_MASK][
					(column >> octave) & QUADRANT_MASK
				];
			threshold += quadrant / QUADRANT_WEIGHT ** (octave + 1);
		}
		return threshold;
	}
);

export const FieldLayer = {
	Structure: 'structure',
	Light: 'light',
} as const;

export type FieldLayer = (typeof FieldLayer)[keyof typeof FieldLayer];

export type FieldBounds = readonly [
	left: number,
	top: number,
	right: number,
	bottom: number,
];

export type FieldSegment = readonly [
	startX: number,
	startY: number,
	endX: number,
	endY: number,
];

function readRamp(tokens: readonly string[]) {
	return tokens.map((token) => {
		const color = readCssColor(token) ?? MISSING_TONE;
		return color.map((channel) => Math.round(channel * COLOR_CHANNEL_MAX));
	});
}

function gaussian(distance: number, width: number) {
	return Math.exp(-((distance / width) ** 2));
}

function quantise(value: number, threshold: number) {
	const scaled = Math.min(1, value) * LEVELS;
	const base = Math.floor(scaled);
	return Math.min(LEVELS, base + (scaled - base > threshold ? 1 : 0));
}

export type LightFieldOptions = {
	unitWidth?: () => number;
	structureTones?: readonly string[];
};

export function createLightField(
	canvas: HTMLCanvasElement,
	root: HTMLElement,
	onResize: () => void,
	{
		unitWidth = () => STAGE.width,
		structureTones = STRUCTURE_TONE_TOKENS,
	}: LightFieldOptions = {}
) {
	const context = canvas.getContext('2d', { alpha: false });
	const structureRamp = readRamp(structureTones);
	const lightRamp = readRamp(DITHER_TONE_TOKENS);
	const paper = structureRamp[LEVELS];
	const toneAt = (light: number, structure: number, threshold: number) => {
		const lightLevel = quantise(light, threshold);
		const structureLevel = quantise(structure, threshold);
		if (lightLevel === 0) return structureRamp[structureLevel];
		return structureLevel === LEVELS ? paper : lightRamp[lightLevel];
	};
	let columns = 0;
	let rows = 0;
	let cell = 1;
	let image: ImageData | null = null;
	let layers: Record<FieldLayer, Float32Array> = {
		structure: new Float32Array(0),
		light: new Float32Array(0),
	};
	let rowWave = new Float32Array(0);
	let rowDiagonalSin = new Float32Array(0);
	let rowDiagonalCos = new Float32Array(0);
	let columnWave = new Float32Array(0);
	let columnDiagonalSin = new Float32Array(0);
	let columnDiagonalCos = new Float32Array(0);

	const center = (index: number) => (index + CENTER) * cell;

	const size = observeCanvasSize(canvas, ({ width, height }) => {
		columns = width;
		rows = height;
		cell = (ditherCell().cssPixels * unitWidth()) / root.clientWidth;
		image = context?.createImageData(columns, rows) ?? null;
		layers = {
			structure: new Float32Array(columns * rows),
			light: new Float32Array(columns * rows),
		};
		columnWave = new Float32Array(columns);
		columnDiagonalSin = new Float32Array(columns);
		columnDiagonalCos = new Float32Array(columns);
		rowWave = new Float32Array(rows);
		rowDiagonalSin = Float32Array.from({ length: rows }, (_, row) =>
			Math.sin(center(row) * AMBIENT.diagonalFrequency)
		);
		rowDiagonalCos = Float32Array.from({ length: rows }, (_, row) =>
			Math.cos(center(row) * AMBIENT.diagonalFrequency)
		);
		onResize();
	});

	function span(
		left: number,
		top: number,
		right: number,
		bottom: number,
		visit: (index: number, x: number, y: number) => void
	) {
		const firstColumn = Math.max(0, Math.floor(left / cell));
		const lastColumn = Math.min(columns - 1, Math.ceil(right / cell));
		const firstRow = Math.max(0, Math.floor(top / cell));
		const lastRow = Math.min(rows - 1, Math.ceil(bottom / cell));
		for (let row = firstRow; row <= lastRow; row++) {
			const y = center(row);
			for (let column = firstColumn; column <= lastColumn; column++) {
				visit(row * columns + column, center(column), y);
			}
		}
	}

	return {
		grid: () => ({ columns, rows, cell }),
		values: (layer: FieldLayer) => layers[layer],
		clear() {
			layers.structure.fill(0);
			layers.light.fill(0);
		},
		ambient(seconds: number, amount: number) {
			const target = layers.structure;
			for (let column = 0; column < columns; column++) {
				const x = center(column);
				const diagonal =
					x * AMBIENT.diagonalFrequency + seconds * AMBIENT.diagonalSpeed;
				columnWave[column] = Math.sin(
					x * AMBIENT.columnFrequency + seconds * AMBIENT.columnSpeed
				);
				columnDiagonalSin[column] = Math.sin(diagonal);
				columnDiagonalCos[column] = Math.cos(diagonal);
			}
			for (let row = 0; row < rows; row++) {
				rowWave[row] = Math.sin(
					center(row) * AMBIENT.rowFrequency - seconds * AMBIENT.rowSpeed
				);
			}
			const gain = amount * AMBIENT.gain;
			for (let row = 0; row < rows; row++) {
				const offset = row * columns;
				for (let column = 0; column < columns; column++) {
					const wave =
						columnWave[column] * rowWave[row] +
						columnDiagonalSin[column] * rowDiagonalCos[row] +
						columnDiagonalCos[column] * rowDiagonalSin[row];
					if (wave > 0) target[offset + column] += wave * gain;
				}
			}
		},
		blob(
			layer: FieldLayer,
			x: number,
			y: number,
			radius: number,
			amount: number,
			clip?: FieldBounds
		) {
			if (amount <= SKIP_BELOW) return;
			const target = layers[layer];
			const reach = radius * FALLOFF_REACH;
			span(x - reach, y - reach, x + reach, y + reach, (index, px, py) => {
				if (
					clip &&
					(px < clip[0] || px > clip[2] || py < clip[1] || py > clip[3])
				) {
					return;
				}
				target[index] += amount * gaussian(Math.hypot(px - x, py - y), radius);
			});
		},
		ring(
			layer: FieldLayer,
			x: number,
			y: number,
			radius: number,
			width: number,
			amount: number,
			dashes = 0
		) {
			if (amount <= SKIP_BELOW) return;
			const target = layers[layer];
			const reach = radius + width * FALLOFF_REACH;
			span(x - reach, y - reach, x + reach, y + reach, (index, px, py) => {
				if (dashes && Math.sin(Math.atan2(py - y, px - x) * dashes) < 0) {
					return;
				}
				target[index] +=
					amount * gaussian(Math.hypot(px - x, py - y) - radius, width);
			});
		},
		rect(
			layer: FieldLayer,
			[left, top, right, bottom]: FieldBounds,
			amount: number,
			softness: number
		) {
			if (amount <= SKIP_BELOW) return;
			const target = layers[layer];
			const reach = softness * FALLOFF_REACH;
			span(
				left - reach,
				top - reach,
				right + reach,
				bottom + reach,
				(index, px, py) => {
					const dx = Math.max(left - px, 0, px - right);
					const dy = Math.max(top - py, 0, py - bottom);
					target[index] += amount * gaussian(Math.hypot(dx, dy), softness);
				}
			);
		},
		frame(
			layer: FieldLayer,
			[left, top, right, bottom]: FieldBounds,
			thickness: number,
			amount: number
		) {
			if (amount <= SKIP_BELOW) return;
			const target = layers[layer];
			const reach = thickness * FALLOFF_REACH;
			span(
				left - reach,
				top - reach,
				right + reach,
				bottom + reach,
				(index, px, py) => {
					const inside = px >= left && px <= right && py >= top && py <= bottom;
					const distance = inside
						? Math.min(px - left, right - px, py - top, bottom - py)
						: Math.hypot(
								Math.max(left - px, 0, px - right),
								Math.max(top - py, 0, py - bottom)
							);
					target[index] += amount * gaussian(distance, thickness);
				}
			);
		},
		line(
			layer: FieldLayer,
			[startX, startY, endX, endY]: FieldSegment,
			width: number,
			amount: number,
			from = 0,
			to = 1
		) {
			if (amount <= SKIP_BELOW || to <= from) return;
			const target = layers[layer];
			const ax = startX + (endX - startX) * from;
			const ay = startY + (endY - startY) * from;
			const bx = startX + (endX - startX) * to;
			const by = startY + (endY - startY) * to;
			const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
			const reach = width * FALLOFF_REACH;
			span(
				Math.min(ax, bx) - reach,
				Math.min(ay, by) - reach,
				Math.max(ax, bx) + reach,
				Math.max(ay, by) + reach,
				(index, px, py) => {
					const along = Math.max(
						0,
						Math.min(
							1,
							((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / lengthSquared
						)
					);
					const distance = Math.hypot(
						px - (ax + along * (bx - ax)),
						py - (ay + along * (by - ay))
					);
					target[index] += amount * gaussian(distance, width);
				}
			);
		},
		draw() {
			if (!(context && image)) return;
			const pixels = image.data;
			const { structure, light } = layers;
			for (let row = 0; row < rows; row++) {
				const bayerRow = (row & BAYER_MASK) * BAYER_SIZE;
				for (let column = 0; column < columns; column++) {
					const index = row * columns + column;
					const threshold = BAYER_THRESHOLDS[bayerRow + (column & BAYER_MASK)];
					const tone = toneAt(light[index], structure[index], threshold);
					const offset = index * RGBA_CHANNELS;
					pixels[offset] = tone[0];
					pixels[offset + 1] = tone[1];
					pixels[offset + 2] = tone[2];
					pixels[offset + ALPHA_INDEX] = COLOR_CHANNEL_MAX;
				}
			}
			context.putImageData(image, 0, 0);
		},
		dispose: size.dispose,
	};
}

export type LightField = ReturnType<typeof createLightField>;

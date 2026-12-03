/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CODE,
	Ease,
	MOTION,
	MS_PER_SECOND,
	SPREAD,
	STAGE,
} from './stage-config';
import { CodeTone } from './stage-content';
import { readStagePalette } from './stage-palette';
import {
	clamp01,
	createFrameLoop,
	createLightCell,
	createTerminal,
	ease,
	hexagonPath,
	inverseEase,
	type LightCell,
	lerp,
	mixRgb,
	prepareCanvas,
	pulse,
	type Rgb,
	rgba,
	type SceneContext,
	shuffledRanks,
	stagePart,
	stepLightCells,
} from './stage-runtime';

const Phase = {
	Typing: 'typing',
	Pause: 'pause',
	Spreading: 'spreading',
} as const;

type Phase = (typeof Phase)[keyof typeof Phase];

const SINGLE_TOKEN = 1;
const LARGEST_CHUNK = Math.max(...CODE.chunkSizes);

const [CENTER_X, CENTER_Y] = CODE.center;
const LAYOUT = Array.from({ length: CODE.count }, (_, index) => {
	const x = CODE.originX + (index % CODE.columns) * CODE.pitchX;
	const y = CODE.originY + Math.floor(index / CODE.columns) * CODE.pitchY;
	const left = x - CODE.cellBounds.left;
	const top = y - CODE.cellBounds.top;
	const right = x + CODE.cellBounds.right;
	const bottom = y + CODE.cellBounds.bottom;
	return {
		x,
		y,
		reach: Math.hypot(
			x + CODE.hexWidth / 2 - CENTER_X,
			y + CODE.hexWidth / 2 - CENTER_Y
		),
		hidden:
			left >= CODE.cover.left &&
			right <= CODE.cover.right &&
			top >= CODE.cover.top &&
			bottom <= CODE.cover.bottom,
	};
});
const FARTHEST = Math.max(...LAYOUT.map((cell) => cell.reach));

function chunkBoundaries(text: string) {
	const tokens = [...text.matchAll(CODE.tokenPattern)];
	const boundaries: number[] = [];
	for (let consumed = 0, group = 0; consumed < tokens.length; group++) {
		let size: number = CODE.chunkSizes[group % CODE.chunkSizes.length];
		if (tokens.length - consumed - size === SINGLE_TOKEN) {
			size = size < LARGEST_CHUNK ? size + 1 : size - 1;
		}
		consumed = Math.min(tokens.length, consumed + size);
		boundaries.push(
			consumed < tokens.length
				? (tokens[consumed].index ?? text.length)
				: text.length
		);
	}
	return boundaries;
}

export function mountCodeScene(context: SceneContext) {
	const { root, clock, signal, reduced } = context;
	const palette = readStagePalette(root);
	const canvas = stagePart<HTMLCanvasElement>(root, 'code-grid');
	const drawing = prepareCanvas(canvas);
	const codeElement = stagePart(root, 'code');
	const characters = [
		...codeElement.querySelectorAll<HTMLElement>('[data-tone]'),
	];
	const toneColor: Record<CodeTone, Rgb> = {
		[CodeTone.Plain]: palette.text,
		[CodeTone.Keyword]: palette.accentSoft,
		[CodeTone.Call]: palette.accent,
		[CodeTone.String]: palette.host,
		[CodeTone.Number]: palette.keyword,
	};
	const targets = characters.map(
		(character) => toneColor[character.dataset.tone as CodeTone] ?? palette.text
	);
	const boundaries = chunkBoundaries(
		characters.map((character) => character.textContent ?? '').join('')
	);
	const shown = new Float64Array(characters.length).fill(Number.NaN);
	const hexagon = new Path2D(hexagonPath(CODE.hexWidth, CODE.hexHeight));
	let cells: LightCell[] = [];
	let spreading = false;
	let spreadElapsed = 0;
	let wave = -1;
	let phase: Phase | null = null;
	let phaseElapsed = 0;
	let ready = false;

	function reveal(index: number, amount: number) {
		if (shown[index] === amount) return;
		shown[index] = amount;
		const character = characters[index];
		character.style.opacity = String(
			CODE.minOpacity + (1 - CODE.minOpacity) * amount
		);
		const [red, green, blue] = mixRgb(palette.line, targets[index], amount);
		character.style.color = `rgb(${red},${green},${blue})`;
	}

	function revealUpTo(count: number) {
		for (let index = 0; index < characters.length; index++) {
			reveal(index, Number(index < count));
		}
	}

	const terminal = createTerminal({
		element: stagePart(root, 'code-terminal'),
		highlight: stagePart(root, 'code-highlight'),
		signal,
		isEnabled: () => ready,
		onActivate: () => {
			if (!ready || wave >= 0) return;
			terminal.press();
			if (!reduced) wave = MOTION.waveStartMs;
		},
	});

	function markReady() {
		ready = true;
		terminal.setEnabled(true);
	}

	function spread(arrived: boolean) {
		const ranks = shuffledRanks(CODE.count);
		cells = LAYOUT.map((cell, index) =>
			createLightCell(
				ranks[index],
				SPREAD.cellFadeMs,
				arrived,
				inverseEase(cell.reach / FARTHEST, SPREAD.ease) * SPREAD.durationMs
			)
		);
		for (const cell of cells) cell.duration = SPREAD.cellFadeMs;
		spreading = true;
		spreadElapsed = 0;
		wave = -1;
	}

	function draw() {
		if (!drawing) return;
		drawing.clearRect(0, 0, STAGE.width, STAGE.height);
		LAYOUT.forEach((cell, index) => {
			if (cell.hidden) return;
			const glow =
				wave >= 0
					? pulse(
							(wave - (cell.reach / FARTHEST) * MS_PER_SECOND) /
								MOTION.waveCellMs
						)
					: 0;
			const light = lerp(cells[index]?.light ?? 0, 1, glow);
			drawing.save();
			drawing.translate(cell.x, cell.y - CODE.hexInset);
			drawing.fillStyle = rgba(palette.line, CODE.baseFill);
			drawing.fill(hexagon);
			drawing.lineWidth = 1;
			drawing.strokeStyle = rgba(palette.line, CODE.baseStroke);
			drawing.stroke(hexagon);
			if (light > 0) {
				drawing.globalAlpha = light;
				drawing.fillStyle = rgba(palette.accentSoft, CODE.litBaseFill);
				drawing.fill(hexagon);
				drawing.strokeStyle = rgba(palette.accent, 1);
				drawing.stroke(hexagon);
				drawing.globalAlpha = 1;
				drawing.fillStyle = rgba(palette.accentSoft, light * CODE.litFill);
				drawing.fill(hexagon);
				if (glow > 0) {
					drawing.fillStyle = rgba(palette.accentSoft, glow * CODE.waveFill);
					drawing.fill(hexagon);
				}
			}
			drawing.restore();
		});
		drawing.fillStyle = rgba(palette.cover, 1);
		drawing.fillRect(
			CODE.cover.left,
			CODE.cover.top,
			CODE.cover.right - CODE.cover.left,
			CODE.cover.bottom - CODE.cover.top
		);
	}

	function typeChunks() {
		let start = 0;
		boundaries.forEach((end, chunk) => {
			const progress = clamp01(
				(phaseElapsed - (chunk + 1) * CODE.lineSpeedMs) / CODE.chunkFadeMs
			);
			const amount = ease(progress, Ease.Decelerate);
			for (let index = start; index < end; index++) reveal(index, amount);
			start = end;
		});
		if (
			phaseElapsed >=
			boundaries.length * CODE.lineSpeedMs + CODE.chunkFadeMs
		) {
			revealUpTo(characters.length);
			phase = Phase.Pause;
			phaseElapsed = 0;
		}
	}

	function advancePhase() {
		if (phase === Phase.Typing) {
			typeChunks();
		} else if (phase === Phase.Pause && phaseElapsed >= CODE.executionPauseMs) {
			terminal.press();
			spread(false);
			phase = Phase.Spreading;
		}
	}

	function advanceLights(delta: number) {
		if (!spreading) return;
		spreadElapsed += delta;
		stepLightCells(cells, spreadElapsed, delta, reduced);
		if (!ready && cells.every((cell) => cell.arrived)) markReady();
	}

	const loop = createFrameLoop(clock, (delta) => {
		phaseElapsed += delta;
		advancePhase();
		advanceLights(delta);
		if (wave >= 0) {
			wave += delta;
			if (wave > MOTION.waveEndMs) wave = -1;
		}
		draw();
	});

	return {
		start() {
			terminal.setEnabled(false);
			ready = false;
			revealUpTo(0);
			phase = Phase.Typing;
			phaseElapsed = 0;
			if (reduced) {
				revealUpTo(characters.length);
				spread(true);
				markReady();
				draw();
				return;
			}
			draw();
			loop.start();
		},
	};
}

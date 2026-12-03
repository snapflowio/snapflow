/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GRID, MOTION, MS_PER_SECOND, SPREAD, STAGE } from './stage-config';
import { GRID_COMMAND } from './stage-content';
import { readStagePalette } from './stage-palette';
import {
	createFrameLoop,
	createLightCell,
	createTerminal,
	inverseEase,
	type LightCell,
	lerp,
	mixRgb,
	prepareCanvas,
	pulse,
	rgba,
	type SceneContext,
	shuffledRanks,
	stagePart,
	stepLightCells,
	typeText,
} from './stage-runtime';

const CELL_COUNT = GRID.columns * GRID.rows;
const HALF_PIXEL = 0.5;

const LAYOUT = Array.from({ length: CELL_COUNT }, (_, index) => {
	const column = index % GRID.columns;
	const row = Math.floor(index / GRID.columns);
	const x = GRID.originX + column * GRID.pitch;
	const y = GRID.originY + row * GRID.pitch;
	const left = x - GRID.cellMargin;
	const top = y - GRID.cellMargin;
	const right = left + GRID.cellBox;
	const bottom = top + GRID.cellBox;
	return {
		x,
		y,
		column,
		row,
		waveDelay:
			(Math.hypot(
				(column - GRID.centerColumn) * GRID.pitch,
				(row - GRID.centerRow) * GRID.pitch
			) /
				Math.hypot(...GRID.waveReach)) *
			MS_PER_SECOND,
		hidden: GRID.hidden.some(
			(area) =>
				left >= area.left &&
				right <= area.right &&
				top >= area.top &&
				bottom <= area.bottom
		),
	};
});

export function mountGridScene(context: SceneContext) {
	const { root, clock, signal, reduced } = context;
	const palette = readStagePalette(root);
	const terminalElement = stagePart(root, 'terminal');
	const name = stagePart(root, 'subject');
	const action = stagePart(root, 'action');
	const canvas = stagePart<HTMLCanvasElement>(root, 'grid');
	const drawing = prepareCanvas(canvas);
	let cells: LightCell[] = [];
	let spreading = false;
	let elapsed = 0;
	let wave = -1;

	const settled = () => spreading && cells.every((cell) => cell.arrived);

	const terminal = createTerminal({
		element: terminalElement,
		highlight: stagePart(root, 'highlight'),
		signal,
		isEnabled: settled,
		onActivate: () => {
			if (reduced || wave >= 0 || !settled()) return;
			wave = MOTION.waveStartMs;
			terminal.press();
		},
	});

	function draw() {
		if (!drawing) return;
		drawing.clearRect(0, 0, STAGE.width, STAGE.height);
		LAYOUT.forEach((cell, index) => {
			if (cell.hidden) return;
			const glow =
				wave >= 0 ? pulse((wave - cell.waveDelay) / MOTION.waveCellMs) : 0;
			const light = lerp(cells[index]?.light ?? 0, 1, glow);
			drawing.beginPath();
			drawing.roundRect(
				cell.x + HALF_PIXEL,
				cell.y + HALF_PIXEL,
				GRID.cell,
				GRID.cell,
				GRID.radius
			);
			drawing.fillStyle = rgba(palette.line, GRID.baseFill);
			drawing.fill();
			if (light > 0) {
				drawing.fillStyle = rgba(palette.sandbox, light * GRID.litFill);
				drawing.fill();
			}
			if (glow > 0) {
				drawing.fillStyle = rgba(palette.sandboxGlow, glow * GRID.waveFill);
				drawing.fill();
			}
			drawing.lineWidth = 1;
			drawing.strokeStyle = rgba(
				mixRgb(palette.line, palette.sandbox, light),
				lerp(GRID.idleStroke, GRID.litStroke, light)
			);
			drawing.stroke();
		});
		const { x, y, width, height, radius } = GRID.cover;
		drawing.fillStyle = rgba(palette.cover, 1);
		drawing.beginPath();
		drawing.roundRect(x, y, width, height, radius);
		drawing.fill();
	}

	function spread(arrived: boolean) {
		const ranks = shuffledRanks(CELL_COUNT);
		cells = LAYOUT.map((cell, index) => {
			const dx = cell.column - GRID.centerColumn;
			const dy = cell.row - GRID.centerRow;
			const angle = Math.atan2(dy, dx);
			const shape =
				1 +
				GRID.shapeA * Math.sin(angle * GRID.shapeFreqA + GRID.shapePhaseA) +
				GRID.shapeB * Math.cos(angle * GRID.shapeFreqB + GRID.shapePhaseB);
			const delay = Math.max(
				0,
				(Math.hypot(dx, dy) / GRID.spreadReach) * SPREAD.durationMs * shape +
					(Math.random() - GRID.jitterBias) * SPREAD.durationMs * GRID.jitter
			);
			return createLightCell(ranks[index], SPREAD.cellFadeMs, arrived, delay);
		});
		const latest = Math.max(...cells.map((cell) => cell.delay), 1);
		for (const cell of cells) {
			cell.delay =
				inverseEase(cell.delay / latest, SPREAD.ease) * SPREAD.durationMs;
		}
		elapsed = 0;
		spreading = true;
		draw();
	}

	const loop = createFrameLoop(clock, (delta) => {
		if (!spreading) return;
		elapsed += delta;
		if (wave >= 0) {
			wave += delta;
			if (wave > MOTION.waveEndMs) wave = -1;
		}
		stepLightCells(cells, elapsed, delta, reduced);
		draw();
	});

	const write = (text: string) => {
		name.textContent = text.slice(0, GRID.nameLength);
		action.textContent = text.slice(GRID.nameLength);
	};
	const read = () => `${name.textContent ?? ''}${action.textContent ?? ''}`;

	return {
		async start() {
			write('');
			draw();
			const command = `${GRID_COMMAND.subject}${GRID_COMMAND.action}`;
			if (reduced) {
				write(command);
				spread(true);
				return;
			}
			await typeText({
				text: command,
				write,
				read,
				element: terminalElement,
				clock,
				signal,
				pauseMs: GRID.executionPauseMs,
			});
			if (signal.aborted) return;
			terminal.press();
			spread(false);
			loop.start();
		},
	};
}

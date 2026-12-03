/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	FieldLayer,
	type LightField,
} from '@/components/landing/features/light-field';
import {
	EVENT,
	LIGHT,
	MACHINE,
	MACHINES,
	REQUESTS,
	SHADE,
	SHIMMER,
} from './capacity-config';
import {
	createWorldMap,
	decodeLandMask,
	geoDistance,
	sampleLand,
	type WorldMap,
} from './world-map';

const CENTER = 0.5;
const TRACE_STEP = 0.5;
const LOCK_RISE = 0.25;
const HALO_CELLS = 4;
const PULSE_START_CELLS = 1.5;

type Point = readonly [x: number, y: number];

type Request = {
	from: Point;
	to: Point;
	bend: Point;
	distance: number;
};

function clamp01(value: number) {
	return Math.max(0, Math.min(1, value));
}

function smooth(value: number) {
	const t = clamp01(value);
	return t * t * (3 - 2 * t);
}

function band(value: number, start: number, end: number) {
	return smooth((value - start) / (end - start));
}

function graticuleDistance(degrees: number, step: number) {
	const offset = ((degrees % step) + step) % step;
	return Math.min(offset, step - offset);
}

function arcControl(from: Point, to: Point): Point {
	const dx = to[0] - from[0];
	const dy = to[1] - from[1];
	const length = Math.hypot(dx, dy) || 1;
	const flip = dx / length > 0 ? 1 : -1;
	const lift = EVENT.arcLift * length;
	return [
		(from[0] + to[0]) / 2 + (dy / length) * lift * flip,
		(from[1] + to[1]) / 2 - (dx / length) * lift * flip,
	];
}

function arcPoint({ from, to, bend }: Request, t: number): Point {
	const a = (1 - t) * (1 - t);
	const b = 2 * (1 - t) * t;
	const c = t * t;
	return [
		a * from[0] + b * bend[0] + c * to[0],
		a * from[1] + b * bend[1] + c * to[1],
	];
}

export function createCapacityScene(field: LightField) {
	const mask = decodeLandMask();
	let statics = new Float32Array(0);
	let landShade = new Float32Array(0);
	let columnX = new Float32Array(0);
	let rowY = new Float32Array(0);
	let machines: Point[] = [];
	let requests: Request[] = [];

	function stamp(
		target: Float32Array,
		column: number,
		row: number,
		value: number
	) {
		const { columns, rows } = field.grid();
		if (column < 0 || row < 0 || column >= columns || row >= rows) return;
		const index = row * columns + column;
		if (value > target[index]) target[index] = value;
	}

	function square(
		target: Float32Array,
		[x, y]: Point,
		cells: number,
		value: number
	) {
		if (value <= 0) return;
		const { cell } = field.grid();
		const left = Math.round(x / cell - cells / 2);
		const top = Math.round(y / cell - cells / 2);
		for (let row = 0; row < cells; row++) {
			for (let column = 0; column < cells; column++) {
				stamp(target, left + column, top + row, value);
			}
		}
	}

	function ring(
		target: Float32Array,
		[x, y]: Point,
		radius: number,
		thickness: number,
		value: number
	) {
		if (value <= 0 || radius <= 0) return;
		const { cell } = field.grid();
		const reach = radius + thickness;
		const firstColumn = Math.floor((x - reach) / cell);
		const lastColumn = Math.ceil((x + reach) / cell);
		const firstRow = Math.floor((y - reach) / cell);
		const lastRow = Math.ceil((y + reach) / cell);
		for (let row = firstRow; row <= lastRow; row++) {
			for (let column = firstColumn; column <= lastColumn; column++) {
				const distance = Math.hypot(
					(column + CENTER) * cell - x,
					(row + CENTER) * cell - y
				);
				if (Math.abs(distance - radius) <= thickness / 2) {
					stamp(target, column, row, value);
				}
			}
		}
	}

	function trace(
		target: Float32Array,
		request: Request,
		progress: number,
		value: number
	) {
		if (value <= 0 || progress <= 0) return;
		const { cell } = field.grid();
		const steps = Math.ceil(
			(request.distance * (1 + EVENT.arcLift) * progress) / (cell * TRACE_STEP)
		);
		for (let step = 0; step <= steps; step++) {
			const [x, y] = arcPoint(request, (progress * step) / steps);
			stamp(target, Math.floor(x / cell), Math.floor(y / cell), value);
		}
	}

	function paintStatics(map: WorldMap, columns: number, rows: number) {
		const { cell } = field.grid();
		const width = columns * cell;
		const height = rows * cell;
		const lineWidth = SHADE.graticuleWidth * cell;
		const glow = (degrees: number, step: number, skip: boolean) =>
			skip
				? 0
				: Math.exp(
						-(
							((graticuleDistance(degrees, step) * map.pixelsPerDegree) /
								lineWidth) **
							2
						)
					);
		for (let row = 0; row < rows; row++) {
			const y = rowY[row];
			const v = y / height;
			const vertical =
				band(v, 0, SHADE.topFade) *
				band(1 - v, 0, SHADE.bottomFade) *
				(1 - SHADE.horizonDim * (1 - v));
			for (let column = 0; column < columns; column++) {
				const x = columnX[column];
				const u = x / width;
				const shade =
					vertical *
					band(u, 0, SHADE.sideFade) *
					band(1 - u, 0, SHADE.sideFade);
				const geo = shade > 0 ? map.unproject(x, y) : null;
				if (!geo) continue;
				const focus =
					1 -
					band(
						Math.hypot(u - SHADE.focusX, v - SHADE.focusY),
						0,
						SHADE.focusReach
					);
				const landTone =
					SHADE.landFar + (SHADE.landNear - SHADE.landFar) * focus;
				const land = band(sampleLand(mask, geo), 0, SHADE.coastline * 2);
				const line = Math.max(
					glow(
						geo[0],
						SHADE.graticuleLongitudeStep,
						column % SHADE.graticuleDash === 0
					),
					glow(
						geo[1],
						SHADE.graticuleLatitudeStep,
						row % SHADE.graticuleDash === 0
					)
				);
				const index = row * columns + column;
				statics[index] =
					shade * (land * landTone + (1 - land) * line * SHADE.graticule);
				landShade[index] = shade * land;
			}
		}
	}

	function placePoints(map: WorldMap, width: number, height: number) {
		const inside = ([x, y]: Point) => x > 0 && x < width && y > 0 && y < height;
		const visible = MACHINES.map((point) => ({
			point,
			screen: map.project(point),
		})).filter(({ screen }) => inside(screen));
		machines = visible.map(({ screen }) => screen);
		requests = REQUESTS.flatMap((point) => {
			const from = map.project(point);
			const nearest = visible.reduce<(typeof visible)[number] | null>(
				(best, candidate) =>
					!best ||
					geoDistance(point, candidate.point) < geoDistance(point, best.point)
						? candidate
						: best,
				null
			);
			if (!(nearest && inside(from))) return [];
			const to = nearest.screen;
			return [
				{
					from,
					to,
					bend: arcControl(from, to),
					distance: Math.hypot(to[0] - from[0], to[1] - from[1]),
				},
			];
		});
	}

	function resize() {
		const { columns, rows, cell } = field.grid();
		const width = columns * cell;
		const height = rows * cell;
		const map = createWorldMap(width, height);
		statics = new Float32Array(columns * rows);
		landShade = new Float32Array(columns * rows);
		columnX = Float32Array.from(
			{ length: columns },
			(_, column) => (column + CENTER) * cell
		);
		rowY = Float32Array.from(
			{ length: rows },
			(_, row) => (row + CENTER) * cell
		);
		paintStatics(map, columns, rows);
		placePoints(map, width, height);
	}

	function shimmer(seconds: number) {
		const structure = field.values(FieldLayer.Structure);
		structure.set(statics);
		const columns = columnX.length;
		const waveX = columnX.map((x) =>
			Math.sin(x * SHIMMER.frequencyX + seconds * SHIMMER.speedX)
		);
		for (let row = 0; row < rowY.length; row++) {
			const waveY = Math.sin(
				rowY[row] * SHIMMER.frequencyY - seconds * SHIMMER.speedY
			);
			const offset = row * columns;
			for (let column = 0; column < columns; column++) {
				const index = offset + column;
				const shade = landShade[index];
				if (shade <= 0) continue;
				const wave = waveX[column] * waveY;
				if (wave > 0) structure[index] += wave * SHIMMER.amount * shade;
			}
		}
	}

	function search(light: Float32Array, request: Request, phase: number) {
		const { cell } = field.grid();
		const present =
			smooth(phase / EVENT.appear) *
			(1 - smooth((phase - EVENT.fadeAt) / EVENT.fade));
		const pulse = (phase % EVENT.pulseEvery) / EVENT.pulseEvery;
		const reachAt = EVENT.searchAt + EVENT.search;
		const grow = smooth((phase - EVENT.searchAt) / EVENT.search);
		const sweep =
			phase < EVENT.searchAt
				? 0
				: 1 - smooth((phase - reachAt) / EVENT.ringFade);
		square(light, request.from, HALO_CELLS, LIGHT.accent * present);
		square(light, request.from, MACHINE.cells, LIGHT.white * present);
		ring(
			light,
			request.from,
			(PULSE_START_CELLS + pulse * EVENT.pulseCells) * cell,
			cell,
			LIGHT.accent * (1 - pulse) * present
		);
		ring(
			light,
			request.from,
			request.distance * grow,
			EVENT.ringCells * cell,
			LIGHT.accent * sweep * present
		);
		return present;
	}

	function answer(light: Float32Array, request: Request, phase: number) {
		const { cell } = field.grid();
		const reachAt = EVENT.searchAt + EVENT.search;
		const age = phase - reachAt;
		const out = 1 - smooth((phase - EVENT.fadeAt) / EVENT.fade);
		const lock = smooth(age / LOCK_RISE) * out;
		if (lock <= 0) return 0;
		const online = clamp01(age / EVENT.online);
		field.blob(
			FieldLayer.Light,
			request.to[0],
			request.to[1],
			EVENT.glowRadius,
			EVENT.glow * lock
		);
		square(light, request.to, HALO_CELLS, LIGHT.bright * lock);
		square(light, request.to, MACHINE.cells, LIGHT.white * lock);
		ring(
			light,
			request.to,
			HALO_CELLS * cell + EVENT.onlineReach * online,
			cell,
			LIGHT.accent * (1 - online) * lock
		);
		trace(light, request, smooth(age / EVENT.beam), LIGHT.accent * out);
		const travel = age - EVENT.beam;
		if (travel > 0) {
			square(
				light,
				arcPoint(request, (travel % EVENT.packet) / EVENT.packet),
				EVENT.packetCells,
				LIGHT.white * out
			);
		}
		return lock;
	}

	function render(seconds: number) {
		field.clear();
		shimmer(seconds);
		const light = field.values(FieldLayer.Light);
		const structure = field.values(FieldLayer.Structure);
		const cycle = Math.floor(seconds / EVENT.period);
		const request = requests.length ? requests[cycle % requests.length] : null;
		const phase = seconds - cycle * EVENT.period;
		const lit = request
			? search(light, request, phase) + answer(light, request, phase)
			: 0;
		for (const machine of machines) {
			if (lit > 0 && request?.to === machine) continue;
			square(structure, machine, MACHINE.cells, MACHINE.level);
		}
		field.draw();
	}

	return { resize, render };
}

export type CapacityScene = ReturnType<typeof createCapacityScene>;

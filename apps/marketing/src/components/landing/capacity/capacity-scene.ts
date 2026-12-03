/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type FieldBounds,
	FieldLayer,
	type LightField,
} from '@/components/landing/features/light-field';
import {
	MACHINE,
	MACHINES,
	ONLINE,
	REQUEST,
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
const OVERLAPPING_FLASHES = Math.ceil(
	(ONLINE.rise + ONLINE.fall) / ONLINE.every
);

type Placed = {
	x: number;
	y: number;
	bounds: FieldBounds;
};

type Request = {
	x: number;
	y: number;
	target: Placed;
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

export function createCapacityScene(field: LightField) {
	const mask = decodeLandMask();
	let statics = new Float32Array(0);
	let landShade = new Float32Array(0);
	let columnX = new Float32Array(0);
	let rowY = new Float32Array(0);
	let machines: Placed[] = [];
	let requests: Request[] = [];

	function place(x: number, y: number): Placed {
		const half = MACHINE.half;
		return { x, y, bounds: [x - half, y - half, x + half, y + half] };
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
		const inside = ([x, y]: readonly [number, number]) =>
			x > 0 && x < width && y > 0 && y < height;
		const visible = MACHINES.map((point) => ({
			point,
			screen: map.project(point),
		})).filter(({ screen }) => inside(screen));
		machines = visible.map(({ screen: [x, y] }) => place(x, y));
		requests = REQUESTS.flatMap((point) => {
			const screen = map.project(point);
			const nearest = visible.reduce<(typeof visible)[number] | null>(
				(best, candidate) =>
					!best ||
					geoDistance(point, candidate.point) < geoDistance(point, best.point)
						? candidate
						: best,
				null
			);
			if (!(nearest && inside(screen))) return [];
			const [x, y] = screen;
			const target = place(...nearest.screen);
			return [
				{ x, y, target, distance: Math.hypot(target.x - x, target.y - y) },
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

	function flashes(seconds: number) {
		if (!machines.length) return;
		const latest = Math.floor(seconds / ONLINE.every);
		for (let back = 0; back <= OVERLAPPING_FLASHES; back++) {
			const flash = latest - back;
			if (flash < 0) continue;
			const age = seconds - flash * ONLINE.every;
			const envelope =
				age < ONLINE.rise
					? smooth(age / ONLINE.rise)
					: 1 - smooth((age - ONLINE.rise) / ONLINE.fall);
			if (envelope <= 0) continue;
			const machine = machines[(flash * ONLINE.stride) % machines.length];
			const spread = clamp01(age / (ONLINE.rise + ONLINE.fall));
			field.rect(
				FieldLayer.Light,
				machine.bounds,
				ONLINE.point * envelope,
				MACHINE.softness
			);
			field.blob(
				FieldLayer.Light,
				machine.x,
				machine.y,
				ONLINE.glowRadius,
				ONLINE.glow * envelope
			);
			field.ring(
				FieldLayer.Light,
				machine.x,
				machine.y,
				ONLINE.ringReach * spread,
				ONLINE.ringWidth,
				ONLINE.ring * envelope * (1 - spread)
			);
		}
	}

	function request(seconds: number) {
		if (!requests.length) return;
		const cycle = Math.floor(seconds / REQUEST.period);
		const phase = seconds - cycle * REQUEST.period;
		const { x, y, target, distance } = requests[cycle % requests.length];
		const presence =
			smooth(phase / REQUEST.arrive) *
			(1 - smooth((phase - REQUEST.leaveAt) / REQUEST.leave));
		const radius = Math.max(0, phase - REQUEST.spreadAt) * REQUEST.speed;
		const reach = Math.max(distance * REQUEST.overshoot, 1);
		const wave = 1 - clamp01(radius / reach);
		const lockAt = REQUEST.spreadAt + distance / REQUEST.speed;
		const lock = smooth((phase - lockAt) / REQUEST.arrive) * presence;
		const beam = smooth((phase - lockAt) / REQUEST.beam);
		field.ring(
			FieldLayer.Light,
			x,
			y,
			radius,
			REQUEST.ringWidth,
			REQUEST.ring * wave * presence
		);
		field.line(
			FieldLayer.Light,
			[x, y, target.x, target.y],
			REQUEST.beamWidth,
			REQUEST.beamAmount * presence,
			0,
			beam
		);
		field.rect(
			FieldLayer.Light,
			target.bounds,
			REQUEST.lockPoint * lock,
			MACHINE.softness
		);
		field.blob(
			FieldLayer.Light,
			target.x,
			target.y,
			REQUEST.lockRadius,
			REQUEST.lock * lock
		);
		field.blob(
			FieldLayer.Light,
			x,
			y,
			REQUEST.haloRadius,
			REQUEST.halo *
				presence *
				(1 -
					REQUEST.pulseDepth +
					REQUEST.pulseDepth * Math.sin(seconds * REQUEST.pulseSpeed))
		);
		field.blob(
			FieldLayer.Light,
			x,
			y,
			REQUEST.pointRadius,
			REQUEST.pointAmount * presence
		);
	}

	function render(seconds: number) {
		field.clear();
		shimmer(seconds);
		for (const machine of machines) {
			field.rect(
				FieldLayer.Structure,
				machine.bounds,
				MACHINE.amount,
				MACHINE.softness
			);
		}
		flashes(seconds);
		request(seconds);
		field.draw();
	}

	return { resize, render };
}

export type CapacityScene = ReturnType<typeof createCapacityScene>;

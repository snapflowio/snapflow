/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { FLOW, MS_PER_SECOND, STAGE, STAGE_CENTER } from './stage-config';
import { readStagePalette, SHADOW_ALPHA } from './stage-palette';
import {
	clamp01,
	createFrameLoop,
	hexagonPath,
	hoverProximity,
	mixRgb,
	type Point,
	pointAlong,
	polylineLength,
	prepareCanvas,
	type Rgb,
	rgba,
	type SceneContext,
	smootherstep,
	stagePart,
	trackPointer,
} from './stage-runtime';

type Group = keyof typeof FLOW.ranges;
type Route = (typeof FLOW.routes)[number];
type Ray = {
	at: number;
	route: Route;
	points: readonly Point[];
	length: number;
	amount: number;
	lastInGroup: boolean;
	distanceStart: number;
	arrived: boolean;
};
type CellGrid = {
	key: string;
	columns: number;
	rows: number;
	pitch: number;
	originX: number;
	originY: number;
	width: number;
	height: number;
};

const FADE_DIVISOR = 3;
const HALF_PIXEL = 0.5;
const QUARTER_TURN = Math.PI / 4;
const HOST_ORDER: readonly number[] = FLOW.hosts.order;
const GROUPS = [
	'hosts',
	'machines',
	'sandboxes',
] as const satisfies readonly Group[];

const HOST_GRID: CellGrid = {
	key: 'hosts',
	columns: FLOW.hosts.columns,
	rows: FLOW.hosts.count / FLOW.hosts.columns,
	pitch: FLOW.hosts.pitch,
	originX: FLOW.hosts.originX,
	originY: FLOW.hosts.originY,
	width: FLOW.hosts.size,
	height: FLOW.hosts.size,
};
const MACHINE_GRID: CellGrid = {
	key: 'machines',
	columns: FLOW.machines.columns,
	rows: FLOW.machines.count / FLOW.machines.columns,
	pitch: FLOW.machines.pitch,
	originX: FLOW.machines.originX,
	originY: FLOW.machines.originY,
	width: FLOW.machines.width,
	height: FLOW.machines.width,
};
const SANDBOX_GRID: CellGrid = {
	key: 'sandboxes',
	columns: FLOW.sandboxes.columns,
	rows: FLOW.sandboxes.count / FLOW.sandboxes.columns,
	pitch: FLOW.sandboxes.pitch,
	originX: FLOW.sandboxes.originX,
	originY: FLOW.sandboxes.originY,
	width: FLOW.sandboxes.size,
	height: FLOW.sandboxes.size,
};

const cellOrigin = (grid: CellGrid, index: number) =>
	[
		grid.originX + (index % grid.columns) * grid.pitch,
		grid.originY + Math.floor(index / grid.columns) * grid.pitch,
	] as const;

export function mountFlowScene(context: SceneContext) {
	const { root, inner, clock, signal, reduced } = context;
	const palette = readStagePalette(root);
	const canvas = stagePart<HTMLCanvasElement>(root, 'flow');
	const drawing = prepareCanvas(canvas);
	const hexagon = new Path2D(
		hexagonPath(FLOW.machines.width, FLOW.machines.height)
	);
	const proximity = hoverProximity();
	const groupColor: Record<Group, Rgb> = {
		hosts: palette.host,
		machines: palette.accent,
		sandboxes: palette.sandbox,
	};
	const pointer = trackPointer(root, inner, signal, () => {
		if (reduced) render();
	});
	const initialLevels = (): Record<Group, number> => ({
		hosts: reduced ? FLOW.ranges.hosts[0] : FLOW.ranges.hosts[1],
		machines: FLOW.ranges.machines[0],
		sandboxes: FLOW.ranges.sandboxes[0],
	});
	let levels = initialLevels();
	let targets = { ...levels };
	let queue: Ray[] = [];
	let rays: Ray[] = [];
	let clockMs = 0;
	let distance = 0;
	let routeIndex = 0;
	let shimmer = 0;
	let activity: number = FLOW.activity;
	let nextGroupAt: number = FLOW.startMs;

	function hovered(grid: CellGrid, index: number) {
		const column = index % grid.columns;
		const row = Math.floor(index / grid.columns);
		const px = pointer.x + STAGE_CENTER.x - grid.originX;
		const py = pointer.y + STAGE_CENTER.y - grid.originY;
		const pointerColumn = Math.floor(px / grid.pitch);
		const pointerRow = Math.floor(py / grid.pitch);
		const inside =
			pointerColumn >= 0 &&
			pointerColumn < grid.columns &&
			pointerRow >= 0 &&
			pointerRow < grid.rows &&
			px % grid.pitch <= grid.width &&
			py % grid.pitch <= grid.height;
		const near =
			pointer.active &&
			inside &&
			Math.abs(column - pointerColumn) + Math.abs(row - pointerRow) <= 1;
		return proximity(`${grid.key}${index}`, clock.now(), near, reduced);
	}

	function boosted(grid: CellGrid, index: number, base: number) {
		return base + (1 - base) * hovered(grid, index);
	}

	function layer(paint: (target: CanvasRenderingContext2D) => void) {
		const offscreen = document.createElement('canvas');
		const target = prepareCanvas(offscreen);
		if (target) paint(target);
		return offscreen;
	}

	function card(
		target: CanvasRenderingContext2D,
		box: (typeof FLOW.cards)[Group]
	) {
		target.save();
		target.beginPath();
		target.roundRect(box.x, box.y, box.width, box.height, FLOW.cardRadius);
		target.fillStyle = rgba(palette.card, 1);
		target.shadowColor = rgba(palette.shadow, SHADOW_ALPHA);
		target.shadowBlur = FLOW.cardShadowBlur;
		target.shadowOffsetY = FLOW.cardShadowY;
		target.fill();
		target.shadowBlur = 0;
		target.lineWidth = 1;
		target.strokeStyle = rgba(palette.line, FLOW.cardStroke);
		target.stroke();
		target.restore();
	}

	const connectors = layer((target) => {
		target.lineWidth = 1;
		target.strokeStyle = rgba(palette.line, FLOW.connectorStroke);
		for (const line of FLOW.connectors) {
			target.beginPath();
			line.forEach(([x, y], index) => {
				if (index === 0) target.moveTo(x, y);
				else target.lineTo(x, y);
			});
			target.stroke();
		}
		target.fillStyle = rgba(palette.tick, 1);
		for (const [x, y] of FLOW.verticalTicks) {
			target.fillRect(
				x - FLOW.tickWidth / 2,
				y - FLOW.tickLength / 2,
				FLOW.tickWidth,
				FLOW.tickLength
			);
		}
		for (const [x, y] of FLOW.horizontalTicks) {
			target.fillRect(
				x - FLOW.tickLength / 2,
				y - FLOW.tickWidth / 2,
				FLOW.tickLength,
				FLOW.tickWidth
			);
		}
	});

	const cards = layer((target) => {
		card(target, FLOW.cards.hosts);
		card(target, FLOW.cards.machines);
		card(target, FLOW.cards.sandboxes);
		for (let index = 0; index < FLOW.machines.count; index++) {
			const [x, y] = cellOrigin(MACHINE_GRID, index);
			target.save();
			target.translate(x, y);
			target.fillStyle = rgba(palette.line, FLOW.baseFill);
			target.fill(hexagon);
			target.strokeStyle = rgba(palette.line, FLOW.connectorStroke);
			target.stroke(hexagon);
			target.restore();
		}
		for (let index = 0; index < FLOW.sandboxes.count; index++) {
			const [x, y] = cellOrigin(SANDBOX_GRID, index);
			target.beginPath();
			target.roundRect(
				x + HALF_PIXEL,
				y + HALF_PIXEL,
				FLOW.sandboxes.size - 1,
				FLOW.sandboxes.size - 1,
				FLOW.sandboxes.radius
			);
			target.fillStyle = rgba(palette.line, FLOW.baseFill);
			target.fill();
			target.strokeStyle = rgba(palette.line, FLOW.connectorStroke);
			target.lineWidth = 1;
			target.stroke();
		}
	});

	function blit(source: HTMLCanvasElement) {
		if (!drawing) return;
		drawing.save();
		drawing.setTransform(1, 0, 0, 1, 0, 0);
		drawing.drawImage(source, 0, 0);
		drawing.restore();
	}

	function drawRay(target: CanvasRenderingContext2D, ray: Ray) {
		const travelled = distance - ray.distanceStart;
		const shift = smootherstep(
			clamp01(
				(travelled / ray.length - FLOW.colorStart) / (1 - FLOW.colorStart)
			)
		);
		const destination = groupColor[ray.route.to];
		const origin =
			ray.route.from === 'hosts' ? destination : groupColor[ray.route.from];
		const color = mixRgb(origin, destination, shift);
		const step =
			Math.min(FLOW.trailLength, ray.length * FLOW.trailShare) /
			FLOW.trailSegments;
		target.lineCap = 'round';
		target.lineWidth = FLOW.lineWidth;
		target.shadowColor = rgba(color, FLOW.glowAlpha);
		target.shadowBlur = FLOW.glow;
		for (let segment = 0; segment < FLOW.trailSegments; segment++) {
			const head = travelled - segment * step;
			const tail = head - step * FLOW.trailOverlap;
			if (head < 0 || tail > ray.length) continue;
			target.beginPath();
			target.moveTo(...pointAlong(ray.points, Math.max(0, tail)));
			target.lineTo(...pointAlong(ray.points, Math.min(ray.length, head)));
			target.strokeStyle = rgba(
				color,
				(1 - segment / FLOW.trailSegments) ** FLOW.trailFalloff
			);
			target.stroke();
		}
		target.shadowBlur = 0;
		target.lineCap = 'butt';
	}

	function hostLight(index: number, calm: number) {
		const ordered = smootherstep(
			clamp01(levels.hosts - HOST_ORDER.indexOf(index))
		);
		const shimmerLevel = smootherstep(
			clamp01(
				(Math.sin(
					shimmer /
						(FLOW.hosts.shimmerPeriod + index * FLOW.hosts.shimmerStep) +
						index * FLOW.hosts.shimmerPhase
				) +
					FLOW.hosts.shimmerBias) /
					FLOW.hosts.shimmerRange
			)
		);
		return boosted(
			HOST_GRID,
			index,
			ordered * (1 - calm) + shimmerLevel * calm
		);
	}

	function drawHosts(target: CanvasRenderingContext2D) {
		const size = FLOW.hosts.size / Math.SQRT2;
		const calm = reduced ? 0 : clamp01(activity / 2);
		target.lineWidth = 1;
		for (let index = 0; index < FLOW.hosts.count; index++) {
			const light = hostLight(index, calm);
			const [x, y] = cellOrigin(HOST_GRID, index);
			target.save();
			target.translate(x + FLOW.hosts.size / 2, y + FLOW.hosts.size / 2);
			target.rotate(QUARTER_TURN);
			target.beginPath();
			target.roundRect(
				-size / 2 + HALF_PIXEL,
				-size / 2 + HALF_PIXEL,
				size - 1,
				size - 1,
				FLOW.hosts.radius
			);
			target.fillStyle = rgba(
				palette.host,
				FLOW.hosts.baseFill +
					(FLOW.hosts.fill + FLOW.hosts.activeFill * calm) * light
			);
			target.fill();
			target.strokeStyle = rgba(
				palette.host,
				1 - FLOW.hosts.strokeDrop * calm * (1 - light)
			);
			target.stroke();
			target.restore();
		}
	}

	function drawMachines(target: CanvasRenderingContext2D) {
		for (let index = 0; index < FLOW.machines.count; index++) {
			const light = boosted(
				MACHINE_GRID,
				index,
				smootherstep(clamp01(levels.machines - index))
			);
			if (light <= 0) continue;
			const [x, y] = cellOrigin(MACHINE_GRID, index);
			target.save();
			target.translate(x, y);
			target.globalAlpha = light;
			target.fillStyle = rgba(palette.accentSoft, FLOW.sandboxes.litFill);
			target.fill(hexagon);
			target.strokeStyle = rgba(palette.accent, 1);
			target.stroke(hexagon);
			target.restore();
		}
	}

	function drawSandboxes(target: CanvasRenderingContext2D) {
		target.lineWidth = 1;
		for (let index = 0; index < FLOW.sandboxes.count; index++) {
			const light = boosted(
				SANDBOX_GRID,
				index,
				smootherstep(clamp01(levels.sandboxes - index))
			);
			if (light <= 0) continue;
			const [x, y] = cellOrigin(SANDBOX_GRID, index);
			target.beginPath();
			target.roundRect(
				x + HALF_PIXEL,
				y + HALF_PIXEL,
				FLOW.sandboxes.size - 1,
				FLOW.sandboxes.size - 1,
				FLOW.sandboxes.radius
			);
			target.globalAlpha = light;
			target.fillStyle = rgba(palette.sandbox, FLOW.sandboxes.litFill);
			target.fill();
			target.strokeStyle = rgba(palette.sandbox, 1);
			target.stroke();
			target.globalAlpha = 1;
		}
	}

	function render() {
		if (!drawing) return;
		drawing.clearRect(0, 0, STAGE.width, STAGE.height);
		blit(connectors);
		for (const ray of rays) drawRay(drawing, ray);
		blit(cards);
		drawHosts(drawing);
		drawMachines(drawing);
		drawSandboxes(drawing);
	}

	function queueGroup(at: number) {
		const route = FLOW.routes[routeIndex];
		const length = polylineLength(route.lanes[0]);
		for (let ray = 0; ray < FLOW.rays; ray++) {
			queue.push({
				at: at + ray * FLOW.spacingMs,
				route,
				points: route.lanes[ray % route.lanes.length],
				length,
				amount: 1 / FLOW.rays,
				lastInGroup: ray === FLOW.rays - 1,
				distanceStart: 0,
				arrived: false,
			});
		}
		routeIndex = (routeIndex + 1) % FLOW.routes.length;
		nextGroupAt = Number.POSITIVE_INFINITY;
	}

	function launchRays() {
		while (queue.length && queue[0].at <= clockMs) {
			const ray = queue.shift();
			if (!ray) break;
			const [low, high] = FLOW.ranges[ray.route.from];
			rays.push({
				...ray,
				distanceStart:
					distance - ((clockMs - ray.at) * FLOW.speed) / MS_PER_SECOND,
			});
			targets[ray.route.from] = Math.max(
				low,
				targets[ray.route.from] - (high - low) * ray.amount
			);
		}
	}

	function scheduleNextGroup() {
		const returning = FLOW.routes[routeIndex].from === 'sandboxes';
		nextGroupAt =
			clockMs +
			FLOW.gapMs +
			(routeIndex === 0 ? FLOW.firstRouteGapMs : 0) +
			(returning ? FLOW.returnGapMs : 0);
	}

	function landRays() {
		for (const ray of rays) {
			if (ray.arrived || distance - ray.distanceStart < ray.length) continue;
			ray.arrived = true;
			const [low, high] = FLOW.ranges[ray.route.to];
			targets[ray.route.to] = Math.min(
				high,
				targets[ray.route.to] + (high - low) * ray.amount
			);
			if (ray.lastInGroup) scheduleNextGroup();
		}
		rays = rays.filter(
			(ray) =>
				distance - ray.distanceStart <
				ray.length +
					Math.min(FLOW.trailLength, ray.length * FLOW.trailShare) +
					FLOW.trailTail
		);
	}

	function settleLevels(delta: number) {
		const settle = 1 - Math.exp(-delta / (FLOW.fadeMs / FADE_DIVISOR));
		for (const group of GROUPS) {
			levels[group] += (targets[group] - levels[group]) * settle;
		}
		activity +=
			(FLOW.activity - activity) *
			(1 - Math.exp(-delta / FLOW.activitySettleMs));
		shimmer += delta * activity;
	}

	const loop = createFrameLoop(clock, (delta) => {
		clockMs += delta;
		distance += (delta * FLOW.speed) / MS_PER_SECOND;
		if (clockMs >= nextGroupAt) queueGroup(nextGroupAt);
		launchRays();
		landRays();
		settleLevels(delta);
		render();
	});

	return {
		start() {
			clockMs = 0;
			distance = 0;
			routeIndex = 0;
			shimmer = 0;
			activity = FLOW.activity;
			queue = [];
			rays = [];
			nextGroupAt = FLOW.startMs;
			levels = initialLevels();
			targets = { ...levels };
			render();
			if (!reduced) loop.start();
		},
	};
}

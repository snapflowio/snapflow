/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Ease,
	HEXAGON,
	LIGHT,
	MOTION,
	SPREAD,
	STAGE,
	STAGE_CENTER,
} from './stage-config';

export type Rgb = readonly [number, number, number];
export type Point = readonly [number, number];

export function createStageClock() {
	let active = false;
	let destroyed = false;
	let frame = 0;
	let last = 0;
	let now = 1;
	let nextId = 0;
	const callbacks = new Map<number, (time: number) => void>();
	const waits = new Set<{ deadline: number; resolve: () => void }>();

	function schedule() {
		if (active && !destroyed && !frame && (callbacks.size || waits.size)) {
			frame = requestAnimationFrame(tick);
		}
	}

	function tick(time: number) {
		frame = 0;
		now += last ? Math.min(time - last, STAGE.maxFrameMs) : 0;
		last = time;
		const pending = [...callbacks.values()];
		callbacks.clear();
		for (const callback of pending) callback(now);
		for (const wait of waits) {
			if (now >= wait.deadline) {
				waits.delete(wait);
				wait.resolve();
			}
		}
		schedule();
	}

	return {
		now: () => now,
		request(callback: (time: number) => void) {
			if (destroyed) return 0;
			nextId += 1;
			callbacks.set(nextId, callback);
			schedule();
			return nextId;
		},
		wait(ms: number) {
			if (destroyed) return Promise.resolve();
			return new Promise<void>((resolve) => {
				waits.add({ deadline: now + ms, resolve });
				schedule();
			});
		},
		setActive(next: boolean) {
			active = next;
			if (!active) {
				cancelAnimationFrame(frame);
				frame = 0;
				last = 0;
			}
			schedule();
		},
		destroy() {
			destroyed = true;
			cancelAnimationFrame(frame);
			callbacks.clear();
			for (const wait of waits) wait.resolve();
			waits.clear();
		},
	};
}

export type StageClock = ReturnType<typeof createStageClock>;

export type SceneContext = {
	root: HTMLElement;
	inner: HTMLElement;
	clock: StageClock;
	signal: AbortSignal;
	reduced: boolean;
};

export function stagePart<Element extends HTMLElement = HTMLElement>(
	root: HTMLElement,
	name: string
) {
	const element = root.querySelector<Element>(`[data-part="${name}"]`);
	if (!element) throw new Error(`Missing stage part ${name}`);
	return element;
}

export function createFrameLoop(
	clock: StageClock,
	step: (deltaMs: number) => void
) {
	let previous = 0;
	let running = false;

	function frame(time: number) {
		const delta = previous
			? Math.max(0, Math.min(time - previous, STAGE.maxFrameMs))
			: 0;
		previous = time;
		step(delta);
		if (running) clock.request(frame);
	}

	return {
		start() {
			if (running) return;
			running = true;
			previous = clock.now();
			clock.request(frame);
		},
		renderOnce() {
			step(0);
		},
	};
}

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
export const lerp = (from: number, to: number, amount: number) =>
	from + (to - from) * amount;
export const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const CUBIC = 3;

export function ease(t: number, kind: Ease) {
	if (kind === Ease.Smooth) return smootherstep(t);
	if (kind === Ease.Decelerate) return 1 - (1 - t) ** CUBIC;
	return t;
}

export function inverseEase(target: number, kind: Ease) {
	let low = 0;
	let high = 1;
	for (let step = 0; step < MOTION.bisectionSteps; step++) {
		const middle = (low + high) / 2;
		if (ease(middle, kind) < target) low = middle;
		else high = middle;
	}
	return (low + high) / 2;
}

export function pulse(t: number) {
	if (t <= 0 || t >= 1) return 0;
	if (t < MOTION.pulsePeak) return smootherstep(t / MOTION.pulsePeak);
	return 1 - smootherstep((t - MOTION.pulsePeak) / (1 - MOTION.pulsePeak));
}

export function shuffledRanks(count: number) {
	const ranks = Array.from({ length: count }, (_, index) => index);
	for (let index = ranks.length - 1; index > 0; index--) {
		const swap = Math.floor(Math.random() * (index + 1));
		[ranks[index], ranks[swap]] = [ranks[swap], ranks[index]];
	}
	return ranks;
}

export function polylineLength(points: readonly Point[]) {
	let total = 0;
	for (let index = 1; index < points.length; index++) {
		const [ax, ay] = points[index - 1];
		const [bx, by] = points[index];
		total += Math.hypot(bx - ax, by - ay);
	}
	return total;
}

export function pointAlong(points: readonly Point[], distance: number): Point {
	let remaining = distance;
	for (let index = 1; index < points.length; index++) {
		const [ax, ay] = points[index - 1];
		const [bx, by] = points[index];
		const length = Math.hypot(bx - ax, by - ay);
		if (remaining <= length) {
			return [
				ax + ((bx - ax) * remaining) / length,
				ay + ((by - ay) * remaining) / length,
			];
		}
		remaining -= length;
	}
	return points[points.length - 1];
}

const HEX_SIDES = 6;
const HEX_START_ANGLE = -Math.PI / 2;

export function hexagonPath(width: number, height: number) {
	const corner = Math.min(width, height) * HEXAGON.cornerRadius;
	const points = Array.from({ length: HEX_SIDES }, (_, index) => {
		const angle = HEX_START_ANGLE + (index * 2 * Math.PI) / HEX_SIDES;
		return [
			width / 2 + (Math.cos(angle) * width) / Math.sqrt(3),
			height / 2 + (Math.sin(angle) * height) / 2,
		] as const;
	});
	const segments = points.map((point, index) => {
		const previous = points[(index + HEX_SIDES - 1) % HEX_SIDES];
		const next = points[(index + 1) % HEX_SIDES];
		const toward = (target: Point) => {
			const length = Math.hypot(target[0] - point[0], target[1] - point[1]);
			return [
				point[0] + ((target[0] - point[0]) * corner) / length,
				point[1] + ((target[1] - point[1]) * corner) / length,
			] as const;
		};
		const entry = toward(previous);
		const exit = toward(next);
		return `${index === 0 ? 'M' : 'L'}${entry[0]} ${entry[1]}Q${point[0]} ${point[1]} ${exit[0]} ${exit[1]}`;
	});
	return `${segments.join('')}Z`;
}

export function rgba([red, green, blue]: Rgb, alpha: number) {
	return `rgba(${red},${green},${blue},${alpha})`;
}

export function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
	return [
		Math.round(lerp(from[0], to[0], amount)),
		Math.round(lerp(from[1], to[1], amount)),
		Math.round(lerp(from[2], to[2], amount)),
	];
}

const HEX_RADIX = 16;
const HEX_CHANNEL = 2;
const RGB_CHANNELS = 3;

export function readStageColors<Name extends string>(
	root: HTMLElement,
	properties: Record<Name, string>
) {
	const probe = document.createElement('canvas').getContext('2d');
	const style = getComputedStyle(root);
	const parse = (value: string): Rgb => {
		if (!probe) return [0, 0, 0];
		probe.fillStyle = value.trim();
		const normalized = String(probe.fillStyle);
		const channels = normalized.startsWith('#')
			? Array.from({ length: RGB_CHANNELS }, (_, index) =>
					Number.parseInt(
						normalized.slice(
							1 + index * HEX_CHANNEL,
							1 + (index + 1) * HEX_CHANNEL
						),
						HEX_RADIX
					)
				)
			: (normalized.match(/[\d.]+/g) ?? []).map(Number);
		const [red = 0, green = 0, blue = 0] = channels;
		return [red, green, blue];
	};
	return Object.fromEntries(
		Object.entries<string>(properties).map(([name, property]) => [
			name,
			parse(style.getPropertyValue(property)),
		])
	) as Record<Name, Rgb>;
}

export function prepareCanvas(canvas: HTMLCanvasElement) {
	canvas.width = STAGE.width * STAGE.pixelRatio;
	canvas.height = STAGE.height * STAGE.pixelRatio;
	const context = canvas.getContext('2d');
	if (!context) return null;
	context.setTransform(STAGE.pixelRatio, 0, 0, STAGE.pixelRatio, 0, 0);
	return context;
}

export function observeStageScale(root: HTMLElement, inner: HTMLElement) {
	new ResizeObserver(() => {
		const scale = root.clientWidth / STAGE.width || 1;
		inner.style.transform = `scale(${scale})`;
		root.style.setProperty('--stage-scale', String(scale));
	}).observe(root);
}

export function trackPointer(
	root: HTMLElement,
	inner: HTMLElement,
	signal: AbortSignal,
	onChange?: () => void
) {
	const pointer = { active: false, x: 0, y: 0 };
	const listen = { signal };
	root.addEventListener(
		'pointermove',
		(event) => {
			if (event.pointerType === 'touch') return;
			const bounds = inner.getBoundingClientRect();
			pointer.x =
				((event.clientX - bounds.left) * STAGE.width) / bounds.width -
				STAGE_CENTER.x;
			pointer.y =
				((event.clientY - bounds.top) * STAGE.height) / bounds.height -
				STAGE_CENTER.y;
			pointer.active = true;
			onChange?.();
		},
		listen
	);
	const leave = () => {
		pointer.active = false;
		onChange?.();
	};
	root.addEventListener('pointerleave', leave, listen);
	root.addEventListener('pointercancel', leave, listen);
	window.addEventListener('blur', leave, listen);
	return pointer;
}

export type LightCell = {
	rank: number;
	duration: number;
	peak: number;
	light: number;
	arrived: boolean;
	elapsed: number;
	from: number;
	to: number;
	hold: number;
	transition: number;
	delay: number;
};

function nextTarget() {
	return Math.random() < LIGHT.offChance
		? 0
		: LIGHT.targetMin + Math.random() * LIGHT.targetRange;
}

export function createLightCell(
	rank: number,
	transition: number,
	arrived: boolean,
	delay: number
): LightCell {
	const peak = LIGHT.peakMin + Math.random() * LIGHT.peakRange;
	const light = arrived && Math.random() >= LIGHT.darkStartChance ? peak : 0;
	return {
		rank,
		duration:
			transition * (LIGHT.durationMin + Math.random() * LIGHT.durationRange),
		peak,
		light,
		arrived,
		elapsed: 0,
		from: light,
		to: nextTarget(),
		hold: LIGHT.firstHoldMin + Math.random() * LIGHT.firstHoldRange,
		transition,
		delay,
	};
}

function laterTarget(light: number) {
	if (light < LIGHT.relightBelow) {
		return LIGHT.relightMin + Math.random() * LIGHT.relightRange;
	}
	if (Math.random() < LIGHT.laterOffChance) return 0;
	return LIGHT.laterMin + Math.random() * LIGHT.laterRange;
}

function arriveCell(cell: LightCell, time: number) {
	const progress = clamp01((time - cell.delay) / cell.duration);
	cell.light = cell.peak * smootherstep(progress);
	if (progress < 1) return;
	cell.arrived = true;
	cell.from = cell.light;
	cell.to = nextTarget();
	cell.elapsed = 0;
}

function twinkleCell(cell: LightCell, delta: number) {
	cell.elapsed += delta * SPREAD.idlePace;
	if (cell.elapsed <= cell.hold) return;
	const progress = clamp01((cell.elapsed - cell.hold) / cell.transition);
	cell.light = lerp(cell.from, cell.to, smootherstep(progress));
	if (progress < 1) return;
	cell.from = cell.light;
	cell.to = laterTarget(cell.light);
	cell.elapsed = 0;
	cell.hold = LIGHT.firstHoldMin + Math.random() * LIGHT.holdRange;
	cell.transition =
		SPREAD.cellFadeMs *
		(LIGHT.transitionMin + Math.random() * LIGHT.transitionRange);
}

export function stepLightCells(
	cells: LightCell[],
	time: number,
	delta: number,
	reduced: boolean
) {
	for (const cell of cells) {
		if (!cell.arrived) {
			arriveCell(cell, time);
		} else if (cell.rank >= SPREAD.activeCells) {
			cell.light +=
				(cell.peak - cell.light) * (1 - Math.exp(-delta / LIGHT.settleMs));
			cell.from = cell.light;
			cell.elapsed = 0;
		} else if (!reduced) {
			twinkleCell(cell, delta);
		}
	}
}

export function createTerminal(options: {
	element: HTMLElement;
	highlight: HTMLElement;
	signal: AbortSignal;
	isEnabled: () => boolean;
	onActivate: () => void;
}) {
	const { element, highlight, signal, isEnabled, onActivate } = options;
	const listen = { signal };
	let held: { id?: number; key?: string } | null = null;
	let activating = false;

	const release = () => {
		held = null;
		element.classList.remove('held');
	};
	const selectionInside = () => {
		const selection = window.getSelection();
		return Boolean(
			selection &&
				!selection.isCollapsed &&
				selection.rangeCount &&
				selection.getRangeAt(0).intersectsNode(element)
		);
	};
	const hold = (by: { id?: number; key?: string }) => {
		element.style.setProperty(
			'--press-duration',
			`${MOTION.pressMs / MOTION.clickSpeed}ms`
		);
		element.classList.remove('pressed');
		element.classList.add('held');
		held = by;
	};
	const activate = () => {
		if (!isEnabled() || selectionInside()) return;
		activating = true;
		try {
			onActivate();
		} finally {
			activating = false;
		}
	};

	element.addEventListener(
		'pointerdown',
		(event) => {
			if (event.button !== 0 || !event.isPrimary || !isEnabled()) return;
			hold({ id: event.pointerId });
		},
		listen
	);
	window.addEventListener(
		'pointerup',
		(event) => {
			if (!held || held.id !== event.pointerId) return;
			const bounds = element.getBoundingClientRect();
			const inside =
				event.clientX >= bounds.left &&
				event.clientX <= bounds.right &&
				event.clientY >= bounds.top &&
				event.clientY <= bounds.bottom;
			release();
			if (inside) activate();
		},
		listen
	);
	window.addEventListener('pointercancel', release, listen);
	window.addEventListener('blur', release, listen);
	element.addEventListener('blur', release, listen);
	element.addEventListener(
		'keydown',
		(event) => {
			if (event.key === 'Escape') {
				release();
				return;
			}
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				if (!event.repeat && isEnabled()) hold({ key: event.key });
			}
		},
		listen
	);
	element.addEventListener(
		'keyup',
		(event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			if (held?.key === event.key) {
				release();
				activate();
			}
		},
		listen
	);
	element.addEventListener(
		'click',
		(event) => {
			if (event.detail === 0 && !held) activate();
		},
		listen
	);
	element.addEventListener(
		'pointerenter',
		(event) => {
			if (event.pointerType !== 'touch' && isEnabled()) {
				element.classList.add('deploy-hover');
			}
		},
		listen
	);
	const unhover = () => element.classList.remove('deploy-hover');
	element.addEventListener('pointerleave', unhover, listen);
	element.addEventListener('pointercancel', unhover, listen);
	element.addEventListener('blur', unhover, listen);

	return {
		press() {
			element.style.setProperty(
				'--click-duration',
				`${MOTION.clickMs / MOTION.clickSpeed}ms`
			);
			highlight.classList.remove('pulse');
			element.classList.remove('pressed');
			void element.offsetWidth;
			highlight.classList.add('pulse');
			if (!activating) element.classList.add('pressed');
		},
		setEnabled(enabled: boolean) {
			element.setAttribute('aria-disabled', String(!enabled));
		},
		release,
	};
}

export async function typeText(options: {
	text: string;
	write: (text: string) => void;
	read: () => string;
	element: HTMLElement;
	clock: StageClock;
	signal: AbortSignal;
	pauseMs: number;
}) {
	const { text, write, read, element, clock, signal, pauseMs } = options;
	element.classList.add('typing');
	for (const character of text) {
		if (signal.aborted) return;
		write(read() + character);
		await clock.wait(MOTION.typeMs);
	}
	if (signal.aborted) return;
	element.classList.remove('typing');
	await clock.wait(pauseMs);
}

export function hoverProximity() {
	const values = new Map<string, { value: number; time: number }>();
	return (key: string, now: number, inside: boolean, reduced: boolean) => {
		const previous = values.get(key) ?? { value: 0, time: now };
		const target = Number(inside);
		const value = reduced
			? target
			: previous.value +
				(target - previous.value) *
					(1 -
						Math.exp(
							-(now - previous.time) /
								(inside ? MOTION.pointerRiseMs : MOTION.pointerFallMs)
						));
		values.set(key, { value, time: now });
		return value;
	};
}

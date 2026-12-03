/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MOTION, RING } from './stage-config';
import { RING_COMMAND } from './stage-content';
import {
	clamp01,
	createFrameLoop,
	createTerminal,
	pulse,
	type SceneContext,
	smootherstep,
	stagePart,
	trackPointer,
	typeText,
} from './stage-runtime';

const ARRIVAL_POLL_MS = 40;
const BOUNCE_RISE = 3;
const BOUNCE_FALL = 2;
const ARRIVAL_EASE = 4;
const IDLE_WAVE = '0';

type Arrival = {
	from: number;
	elapsed: number;
	delay: number;
	duration: number;
};

type Pill = {
	entry: HTMLElement;
	pill: HTMLElement;
	slot: number;
	index: number;
	placed: boolean;
	arrival: Arrival | null;
	magnetX: number;
	magnetY: number;
	wave: string;
};

export function mountRingScene(context: SceneContext) {
	const { root, inner, clock, signal, reduced } = context;
	const terminalElement = stagePart(root, 'terminal');
	const action = stagePart(root, 'action');
	const ring = stagePart(root, 'ring');
	const pointer = trackPointer(root, inner, signal);
	const hovered = new Set<Pill>();
	const slotCount = RING.slots.length;
	const pills: Pill[] = [
		...ring.querySelectorAll<HTMLElement>('[data-pill]'),
	].map((entry, index) => ({
		entry,
		pill: stagePart(entry, 'pill'),
		slot: Number(entry.dataset.slot),
		index,
		placed: false,
		arrival: null,
		magnetX: 0,
		magnetY: 0,
		wave: IDLE_WAVE,
	}));
	let pace = 1;
	let time = 0;
	let highlight = -1;

	for (const pill of pills) {
		const wrap = stagePart(pill.entry, 'pill-wrap');
		wrap.addEventListener(
			'pointerenter',
			(event) => {
				if (event.pointerType !== 'touch') hovered.add(pill);
			},
			{ signal }
		);
		const leave = () => hovered.delete(pill);
		wrap.addEventListener('pointerleave', leave, { signal });
		wrap.addEventListener('pointercancel', leave, { signal });
	}

	const allPlaced = () => pills.every((pill) => pill.placed && !pill.arrival);

	const terminal = createTerminal({
		element: terminalElement,
		highlight: stagePart(root, 'highlight'),
		signal,
		isEnabled: () => action.textContent === RING_COMMAND.final,
		onActivate: () => {
			terminal.press();
			if (!reduced && highlight < 0 && allPlaced()) highlight = 0;
		},
	});

	function advanceSweep(delta: number) {
		if (highlight < 0) return -1;
		highlight += delta * RING.highlightSpeed;
		if (highlight > RING.highlightMs) highlight = -1;
		return highlight < 0 ? -1 : highlight;
	}

	function sweepWaves(delta: number) {
		const placed = allPlaced();
		const sweep = advanceSweep(delta);
		for (const pill of pills) {
			const strength = placed && sweep >= 0 ? sweepStrength(pill, sweep) : 0;
			const wave = String(
				Math.max(Number(hovered.has(pill)), strength * RING.highlightBoost)
			);
			if (pill.wave !== wave) {
				pill.wave = wave;
				pill.pill.style.setProperty('--wave', wave);
			}
		}
	}

	function sweepStrength(pill: Pill, sweep: number) {
		const offset = (pill.slot / (slotCount - 1)) * RING.highlightSpanMs;
		return pulse((sweep - offset) / RING.highlightCellMs);
	}

	function arrive(
		pill: Pill,
		arrival: Arrival,
		anchorX: number,
		delta: number
	) {
		arrival.elapsed += delta * pace;
		const progress = clamp01(
			(arrival.elapsed - arrival.delay) / arrival.duration
		);
		const remaining = 1 - progress;
		const bounce =
			RING.bounce * progress ** BOUNCE_RISE * remaining ** BOUNCE_FALL;
		pill.pill.style.opacity = String(clamp01(progress * RING.fadeInFactor));
		if (progress === 1) pill.arrival = null;
		return {
			x:
				anchorX +
				(arrival.from - anchorX) * remaining ** ARRIVAL_EASE +
				Math.sign(anchorX - arrival.from) * bounce,
			presence: smootherstep(progress),
		};
	}

	function floatOffset(pill: Pill, presence: number) {
		const float = reduced ? 0 : presence * RING.floatAmount;
		return {
			x:
				Math.sin(
					time / (RING.floatPeriodX + pill.index * RING.floatStepX) +
						pill.index * RING.floatPhaseX
				) *
				RING.floatX *
				float,
			y:
				Math.sin(
					time / (RING.floatPeriodY + pill.index * RING.floatStepY) +
						pill.index * RING.floatPhaseY
				) *
				RING.floatY *
				float,
		};
	}

	function attract(
		pill: Pill,
		x: number,
		y: number,
		presence: number,
		ease: number
	) {
		const towardX = pointer.x - x;
		const towardY = pointer.y - y;
		const reach = clamp01(1 - Math.hypot(towardX, towardY) / RING.magnetRadius);
		const pull =
			pointer.active && !reduced
				? smootherstep(reach) *
					RING.magnetScale *
					RING.magnetStrength *
					presence
				: 0;
		pill.magnetX += (towardX * pull - pill.magnetX) * ease;
		pill.magnetY += (towardY * pull - pill.magnetY) * ease;
	}

	function place(pill: Pill, delta: number, magnetEase: number) {
		const [anchorX, anchorY] = RING.slots[pill.slot];
		const { x: arrivedX, presence } = pill.arrival
			? arrive(pill, pill.arrival, anchorX, delta)
			: { x: anchorX, presence: 1 };
		const float = floatOffset(pill, presence);
		const x = arrivedX + float.x;
		const y = anchorY + float.y;
		attract(pill, x, y, presence, magnetEase);
		pill.entry.style.transform = `translate(${x + pill.magnetX}px,${y + pill.magnetY}px)`;
	}

	function step(delta: number) {
		const paceTarget = hovered.size ? RING.hoverPace : 1;
		pace += (paceTarget - pace) * (1 - Math.exp(-delta / RING.settleMs));
		time += reduced ? 0 : delta * pace;
		sweepWaves(delta);
		const magnetEase = 1 - Math.exp(-delta / RING.settleMs);
		for (const pill of pills) {
			if (pill.placed) place(pill, delta, magnetEase);
		}
	}

	const loop = createFrameLoop(clock, step);

	function enter(slots: readonly number[], fromLeft: boolean) {
		slots.forEach((slot, order) => {
			const pill = pills.find((candidate) => candidate.slot === slot);
			if (!pill) return;
			pill.placed = true;
			pill.arrival = {
				from: fromLeft ? -RING.enterFromX : RING.enterFromX,
				elapsed: 0,
				delay: (order * RING.enterStaggerMs) / RING.enterSpeed,
				duration: RING.enterMs / RING.enterSpeed,
			};
		});
		loop.start();
	}

	async function arrivals() {
		while (!signal.aborted && pills.some((pill) => pill.arrival)) {
			await clock.wait(ARRIVAL_POLL_MS);
		}
	}

	const write = (text: string) => {
		action.textContent = text;
	};
	const read = () => action.textContent ?? '';
	const type = (text: string) =>
		typeText({
			text,
			write,
			read,
			element: terminalElement,
			clock,
			signal,
			pauseMs: RING.executionPauseMs,
		});

	function reset() {
		root.style.setProperty('--t-enter', RING.enterTransition);
		write('');
		for (const pill of pills) {
			pill.entry.style.transform = `translate(${RING.offscreenX}px,0)`;
			pill.pill.style.setProperty('--wave', IDLE_WAVE);
			pill.pill.style.opacity = '0';
		}
	}

	function showFinal() {
		write(RING_COMMAND.final);
		for (const pill of pills) {
			pill.placed = true;
			pill.pill.style.opacity = '1';
		}
		loop.renderOnce();
	}

	async function erase() {
		terminalElement.classList.add('typing');
		while (read().length && !signal.aborted) {
			write(read().slice(0, -1));
			await clock.wait(MOTION.typeMs);
		}
	}

	async function run(
		text: string,
		slots: readonly number[],
		fromLeft: boolean
	) {
		await type(text);
		if (signal.aborted) return;
		terminal.press();
		enter(slots, fromLeft);
		await arrivals();
	}

	return {
		async start() {
			reset();
			if (reduced) {
				showFinal();
				return;
			}
			await run(RING_COMMAND.first, RING.machineSlots, true);
			await clock.wait(RING.holdMs);
			if (signal.aborted) return;
			await erase();
			await clock.wait(RING.retypePauseMs);
			if (signal.aborted) return;
			await run(RING_COMMAND.final, RING.capabilitySlots, false);
		},
	};
}

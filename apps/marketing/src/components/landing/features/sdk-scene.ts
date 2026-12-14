/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimeline, stagger } from 'animejs';
import { type FieldBounds, FieldLayer, type LightField } from './light-field';
import { type SceneRun, STAGE, STAGE_PART } from './stage-config';

const HALF = 0.5;

const CodeState = {
	Idle: 'idle',
	Active: 'active',
	Done: 'done',
} as const;

const LAYOUT = {
	box: [400, 150, 560, 310],
	coreColumns: 4,
	coreRows: 2,
	coreLeft: 424,
	coreTop: 202,
	coreStepX: 37,
	coreStepY: 56,
	coreHalfWidth: 9,
	coreHalfHeight: 13,
	portY: 230,
	portGap: 4,
	pulseGap: 16,
} as const;

const STEPS = [
	{ block: 0, at: 400, pulseAt: 600 },
	{ block: 1, at: 3000, pulseAt: 3200 },
	{ block: 2, at: 6200, pulseAt: 6400 },
] as const;

const TIMING = {
	appear: 300,
	openAt: 1200,
	open: 900,
	coresAt: 1700,
	cores: 500,
	coreStagger: 70,
	runAt: 3800,
	run: 600,
	portAt: 7000,
	port: 1100,
	doneAt: 9400,
	fadeAt: 9800,
	fade: 900,
	pulseRise: 100,
	pulseHold: 500,
	pulseFall: 150,
	rest: 300,
	still: 8400,
} as const;

const LOOK = {
	ambient: 0.06,
	frameWidth: 2,
	frameAmount: 0.6,
	coreIdle: 0.45,
	coreDim: 0.5,
	coreSoftness: 2,
	coreLightSoftness: 2.5,
	runBase: 0.35,
	runRange: 0.45,
	runSpeed: 3.2,
	runPhase: 0.8,
	glowRadius: 70,
	glowAmount: 0.18,
	portWidth: 2.2,
	portAmount: 0.85,
	tipRadius: 4,
	tipAmount: 1.4,
	pulseRadius: 7,
	pulseAmount: 0.95,
	trailWidth: 1.5,
	trailAmount: 0.35,
	trailLength: 0.3,
	visible: 0.01,
} as const;

function codeState(position: number, step: number) {
	if (position === step) return CodeState.Active;
	return position < step ? CodeState.Done : CodeState.Idle;
}

export function createSdkScene(field: LightField, root: HTMLElement): SceneRun {
	const code = root.querySelector<HTMLElement>(
		`[data-part="${STAGE_PART.code}"]`
	);
	const blocks = [
		...root.querySelectorAll<HTMLElement>(
			`[data-part="${STAGE_PART.codeBlock}"]`
		),
	];
	const [boxLeft, boxTop, boxRight, boxBottom] = LAYOUT.box;
	const box = { open: 0, run: 0, port: 0, presence: 1 };
	const cores = Array.from(
		{ length: LAYOUT.coreColumns * LAYOUT.coreRows },
		(_, index) => {
			const x =
				LAYOUT.coreLeft + (index % LAYOUT.coreColumns) * LAYOUT.coreStepX;
			const y =
				LAYOUT.coreTop +
				Math.floor(index / LAYOUT.coreColumns) * LAYOUT.coreStepY;
			const bounds: FieldBounds = [
				x - LAYOUT.coreHalfWidth,
				y - LAYOUT.coreHalfHeight,
				x + LAYOUT.coreHalfWidth,
				y + LAYOUT.coreHalfHeight,
			];
			return { bounds, on: 0 };
		}
	);
	const progress = { step: 0 };
	const pulse = { block: 0, amount: 0, travel: 0 };
	let shownStep = -1;

	const timeline = createTimeline({
		loop: true,
		autoplay: false,
		loopDelay: TIMING.rest,
	})
		.set(progress, { step: 0 }, 0)
		.add(box, { presence: [0, 1], duration: TIMING.appear }, 0);

	STEPS.forEach((step, index) => {
		timeline
			.set(progress, { step: index + 1 }, step.at)
			.set(pulse, { block: step.block }, step.pulseAt)
			.add(
				pulse,
				{
					amount: [
						{ to: 1, duration: TIMING.pulseRise },
						{ to: 1, duration: TIMING.pulseHold },
						{ to: 0, duration: TIMING.pulseFall },
					],
					travel: [0, 1],
					duration: TIMING.pulseRise + TIMING.pulseHold + TIMING.pulseFall,
					ease: 'inOutSine',
				},
				step.pulseAt
			);
	});

	timeline
		.add(
			box,
			{ open: [0, 1], duration: TIMING.open, ease: 'outSine' },
			TIMING.openAt
		)
		.add(
			cores,
			{
				on: [0, LOOK.coreIdle],
				duration: TIMING.cores,
				delay: stagger(TIMING.coreStagger, {
					grid: [LAYOUT.coreColumns, LAYOUT.coreRows],
					from: 0,
				}),
				ease: 'outQuad',
			},
			TIMING.coresAt
		)
		.add(box, { run: [0, 1], duration: TIMING.run }, TIMING.runAt)
		.add(
			box,
			{ port: [0, 1], duration: TIMING.port, ease: 'inOutQuad' },
			TIMING.portAt
		)
		.set(progress, { step: STEPS.length + 1 }, TIMING.doneAt)
		.add(
			box,
			{ presence: 0, duration: TIMING.fade, ease: 'inQuad' },
			TIMING.fadeAt
		)
		.set(box, { open: 0, run: 0, port: 0 }, TIMING.fadeAt + TIMING.fade)
		.set(cores, { on: 0 }, TIMING.fadeAt + TIMING.fade);

	function showStep() {
		const step = Math.round(progress.step);
		if (step === shownStep) return;
		shownStep = step;
		blocks.forEach((block, index) => {
			block.dataset.state = codeState(index + 1, step);
		});
	}

	function pulseSource() {
		const block = blocks[pulse.block];
		if (!(code && block)) return null;
		return {
			x: code.offsetLeft + code.offsetWidth + LAYOUT.pulseGap,
			y: code.offsetTop + block.offsetTop + block.offsetHeight * HALF,
		};
	}

	function render(seconds: number) {
		const presence = box.presence;
		showStep();
		field.clear();
		field.ambient(seconds, LOOK.ambient);
		field.frame(
			FieldLayer.Structure,
			LAYOUT.box,
			LOOK.frameWidth,
			LOOK.frameAmount * box.open * presence
		);
		cores.forEach((core, index) => {
			const wave =
				box.run > 0
					? Math.max(
							0,
							Math.sin(seconds * LOOK.runSpeed - index * LOOK.runPhase)
						)
					: 0;
			field.rect(
				FieldLayer.Structure,
				core.bounds,
				core.on * presence * (1 - box.run * LOOK.coreDim),
				LOOK.coreSoftness
			);
			field.rect(
				FieldLayer.Light,
				core.bounds,
				box.run * (LOOK.runBase + LOOK.runRange * wave) * presence,
				LOOK.coreLightSoftness
			);
		});
		field.blob(
			FieldLayer.Light,
			(boxLeft + boxRight) * HALF,
			(boxTop + boxBottom) * HALF,
			LOOK.glowRadius,
			LOOK.glowAmount * box.run * presence
		);
		if (box.port > 0) {
			const start = boxRight + LAYOUT.portGap;
			field.line(
				FieldLayer.Light,
				[start, LAYOUT.portY, STAGE.width, LAYOUT.portY],
				LOOK.portWidth,
				LOOK.portAmount * presence,
				0,
				box.port
			);
			field.blob(
				FieldLayer.Structure,
				start + (STAGE.width - start) * box.port,
				LAYOUT.portY,
				LOOK.tipRadius,
				LOOK.tipAmount * presence * box.port
			);
		}
		const source = pulse.amount > LOOK.visible ? pulseSource() : null;
		if (source) {
			const x = source.x + (boxLeft - source.x) * pulse.travel;
			const y = source.y + (LAYOUT.portY - source.y) * pulse.travel;
			field.blob(
				FieldLayer.Light,
				x,
				y,
				LOOK.pulseRadius,
				LOOK.pulseAmount * pulse.amount
			);
			field.line(
				FieldLayer.Light,
				[source.x, source.y, x, y],
				LOOK.trailWidth,
				LOOK.trailAmount * pulse.amount,
				Math.max(0, pulse.travel - LOOK.trailLength) /
					Math.max(pulse.travel, LOOK.visible),
				1
			);
		}
		field.draw();
	}

	return { timeline, render, stillMs: TIMING.still };
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimeline, eases, stagger, utils } from 'animejs';
import { type FieldBounds, FieldLayer, type LightField } from './light-field';
import type { SceneRun } from './stage-config';

const RANDOM_DECIMALS = 4;
const HALF = 0.5;

const LAYOUT = {
	machineCount: 8,
	firstWave: 5,
	columns: 2,
	left: 74,
	top: 82,
	stepX: 74,
	stepY: 92,
	machineHalf: 22,
	coreHalf: 9,
	pool: [420, 210, 560, 430],
	poolInset: 8,
	poolFlashInset: 6,
	poolFill: 0.86,
	surfaceDepth: 22,
	surfaceStep: 8,
	tickCount: 5,
	tickBottom: 418,
	tickStep: 16,
	tickLeft: 590,
	tickRight: 606,
	tickHalf: 4,
} as const;

const PARTICLES = {
	seed: 11,
	variants: 64,
	interval: 0.16,
	flightMin: 2.4,
	flightRange: 0.8,
	jitter: 50,
	exitOffset: 26,
	arcX: 300,
	arcLift: 60,
	landingDepth: 6,
	radius: 4.5,
	amount: 0.9,
	arrivalStretch: 1.15,
	liveFrom: 0.6,
	liveRange: 0.4,
} as const;

const TIMING = {
	appear: 400,
	joinAt: 200,
	join: 1200,
	firstStagger: 380,
	workAt: 600,
	work: 600,
	firstWorkDelay: 400,
	emitAt: 1400,
	emit: 600,
	fillAt: 1600,
	firstFill: 3600,
	firstSettle: 5300,
	secondJoinAt: 5600,
	secondStagger: 420,
	secondWorkAt: 6000,
	secondWorkDelay: 500,
	secondFillAt: 6400,
	secondFill: 3000,
	secondSettle: 9500,
	flashRise: 160,
	flashFall: 800,
	drainAt: 150,
	drain: 900,
	tickAt: 200,
	tick: 500,
	quietAt: 10600,
	fadeAt: 11000,
	fade: 900,
	rest: 300,
	still: 8400,
} as const;

const LOOK = {
	ambient: 0.08,
	slotAmount: 0.07,
	slotSoftness: 2,
	machineAmount: 0.52,
	machineSoftness: 2.5,
	coreAmount: 0.85,
	coreSoftness: 3,
	pulseBase: 0.75,
	pulseRange: 0.25,
	pulseSpeed: 2,
	pulsePhase: 1.7,
	poolFrameWidth: 1.4,
	poolFrameAmount: 0.32,
	poolBody: 0.34,
	poolBodySoftness: 3,
	poolGlow: 0.22,
	poolGlowSoftness: 8,
	waveFrequency: 0.05,
	waveSpeed: 1.4,
	waveHeight: 2.5,
	waveWidth: 1.8,
	waveAmount: 0.85,
	flashAmount: 0.95,
	flashSoftness: 3,
	tickAmount: 1.1,
	tickSoftness: 1.5,
	visible: 0.005,
} as const;

function createParticleTable() {
	const random = utils.createSeededRandom(PARTICLES.seed);
	const unit = () => random(0, 1, RANDOM_DECIMALS);
	return Array.from({ length: PARTICLES.variants }, () => ({
		machine: random(0, LAYOUT.machineCount - 1),
		flight: PARTICLES.flightMin + unit() * PARTICLES.flightRange,
		jitter: (unit() - HALF) * PARTICLES.jitter,
	}));
}

export function createHostsScene(field: LightField): SceneRun {
	const machines = Array.from({ length: LAYOUT.machineCount }, (_, index) => {
		const x = LAYOUT.left + (index % LAYOUT.columns) * LAYOUT.stepX;
		const y = LAYOUT.top + Math.floor(index / LAYOUT.columns) * LAYOUT.stepY;
		const bounds: FieldBounds = [
			x - LAYOUT.machineHalf,
			y - LAYOUT.machineHalf,
			x + LAYOUT.machineHalf,
			y + LAYOUT.machineHalf,
		];
		const core: FieldBounds = [
			x - LAYOUT.coreHalf,
			y - LAYOUT.coreHalf,
			x + LAYOUT.coreHalf,
			y + LAYOUT.coreHalf,
		];
		return { x, y, bounds, core, join: 0, work: 0 };
	});
	const firstWave = machines.slice(0, LAYOUT.firstWave);
	const secondWave = machines.slice(LAYOUT.firstWave);
	const pool = { level: 0, flash: 0 };
	const ticks = Array.from({ length: LAYOUT.tickCount }, (_, index) => {
		const y = LAYOUT.tickBottom - index * LAYOUT.tickStep;
		const bounds: FieldBounds = [
			LAYOUT.tickLeft,
			y - LAYOUT.tickHalf,
			LAYOUT.tickRight,
			y + LAYOUT.tickHalf,
		];
		return { bounds, on: 0 };
	});
	const scene = { emit: 0, presence: 1 };
	const particles = createParticleTable();
	const longestFlight = PARTICLES.flightMin + PARTICLES.flightRange;

	const timeline = createTimeline({
		loop: true,
		autoplay: false,
		loopDelay: TIMING.rest,
	})
		.set(ticks, { on: 0 }, 0)
		.add(scene, { presence: [0, 1], duration: TIMING.appear }, 0)
		.add(
			firstWave,
			{
				join: [0, 1],
				duration: TIMING.join,
				delay: stagger(TIMING.firstStagger),
				ease: 'outSine',
			},
			TIMING.joinAt
		)
		.add(
			firstWave,
			{
				work: [0, 1],
				duration: TIMING.work,
				delay: stagger(TIMING.firstStagger, { start: TIMING.firstWorkDelay }),
				ease: 'outQuad',
			},
			TIMING.workAt
		)
		.add(scene, { emit: [0, 1], duration: TIMING.emit }, TIMING.emitAt)
		.add(
			pool,
			{ level: [0, 1], duration: TIMING.firstFill, ease: 'linear' },
			TIMING.fillAt
		);

	const settle = (tick: number, at: number) =>
		timeline
			.add(
				pool,
				{
					flash: [
						{ to: 1, duration: TIMING.flashRise },
						{ to: 0, duration: TIMING.flashFall },
					],
				},
				at
			)
			.add(
				pool,
				{ level: 0, duration: TIMING.drain, ease: 'inOutQuad' },
				at + TIMING.drainAt
			)
			.add(
				ticks[tick],
				{ on: [0, 1], duration: TIMING.tick, ease: 'outQuad' },
				at + TIMING.tickAt
			);

	settle(0, TIMING.firstSettle);
	timeline
		.add(
			secondWave,
			{
				join: [0, 1],
				duration: TIMING.join,
				delay: stagger(TIMING.secondStagger),
				ease: 'outSine',
			},
			TIMING.secondJoinAt
		)
		.add(
			secondWave,
			{
				work: [0, 1],
				duration: TIMING.work,
				delay: stagger(TIMING.secondStagger, {
					start: TIMING.secondWorkDelay,
				}),
				ease: 'outQuad',
			},
			TIMING.secondWorkAt
		)
		.add(
			pool,
			{ level: 1, duration: TIMING.secondFill, ease: 'linear' },
			TIMING.secondFillAt
		);
	settle(1, TIMING.secondSettle);
	timeline
		.add(scene, { emit: 0, duration: TIMING.emit }, TIMING.quietAt)
		.add(
			scene,
			{ presence: 0, duration: TIMING.fade, ease: 'inQuad' },
			TIMING.fadeAt
		)
		.set(machines, { join: 0, work: 0 }, TIMING.fadeAt + TIMING.fade);

	const [poolLeft, poolTop, poolRight, poolBottom] = LAYOUT.pool;
	const poolCenter = (poolLeft + poolRight) * HALF;
	const poolDepth = (poolBottom - poolTop) * LAYOUT.poolFill;

	function renderParticles(seconds: number, surface: number) {
		const first = Math.floor((seconds - longestFlight) / PARTICLES.interval);
		const last = Math.floor(seconds / PARTICLES.interval);
		for (let launch = Math.max(0, first); launch <= last; launch++) {
			const particle = particles[launch % PARTICLES.variants];
			const progress =
				(seconds - launch * PARTICLES.interval) / particle.flight;
			if (progress < 0 || progress >= 1) continue;
			const source = machines[particle.machine];
			const live = utils.clamp(
				(source.work - PARTICLES.liveFrom) / PARTICLES.liveRange,
				0,
				1
			);
			const amount =
				PARTICLES.amount *
				live *
				scene.emit *
				scene.presence *
				Math.sin(Math.PI * Math.min(1, progress * PARTICLES.arrivalStretch));
			if (amount <= LOOK.visible) continue;
			const eased = eases.inOutQuad(progress);
			const startX = source.x + PARTICLES.exitOffset;
			const startY = source.y;
			const endX = poolCenter + particle.jitter;
			const endY = surface - PARTICLES.landingDepth;
			const arcY = Math.min(startY, endY) - PARTICLES.arcLift;
			const rest = 1 - eased;
			field.blob(
				FieldLayer.Light,
				rest * rest * startX +
					2 * rest * eased * PARTICLES.arcX +
					eased * eased * endX,
				rest * rest * startY + 2 * rest * eased * arcY + eased * eased * endY,
				PARTICLES.radius,
				amount
			);
		}
	}

	function render(seconds: number) {
		const presence = scene.presence;
		const surface = poolBottom - pool.level * poolDepth;
		field.clear();
		field.ambient(seconds, LOOK.ambient);
		machines.forEach((machine, index) => {
			const pulse =
				LOOK.pulseBase +
				LOOK.pulseRange *
					Math.sin(seconds * LOOK.pulseSpeed + index * LOOK.pulsePhase);
			field.rect(
				FieldLayer.Structure,
				machine.bounds,
				LOOK.slotAmount,
				LOOK.slotSoftness
			);
			field.rect(
				FieldLayer.Structure,
				machine.bounds,
				LOOK.machineAmount * machine.join * presence,
				LOOK.machineSoftness
			);
			field.rect(
				FieldLayer.Light,
				machine.core,
				LOOK.coreAmount * machine.work * pulse * presence,
				LOOK.coreSoftness
			);
		});
		renderParticles(seconds, surface);
		field.frame(
			FieldLayer.Structure,
			LAYOUT.pool,
			LOOK.poolFrameWidth,
			LOOK.poolFrameAmount * presence
		);
		if (pool.level > LOOK.visible) {
			const left = poolLeft + LAYOUT.poolInset;
			const right = poolRight - LAYOUT.poolInset;
			field.rect(
				FieldLayer.Light,
				[
					left,
					surface + LAYOUT.poolInset * HALF,
					right,
					poolBottom - LAYOUT.poolFlashInset,
				],
				LOOK.poolBody * presence,
				LOOK.poolBodySoftness
			);
			field.rect(
				FieldLayer.Light,
				[
					left,
					surface + LAYOUT.poolInset * HALF,
					right,
					surface + LAYOUT.surfaceDepth,
				],
				LOOK.poolGlow * presence,
				LOOK.poolGlowSoftness
			);
			const wave = (x: number) =>
				surface +
				Math.sin(x * LOOK.waveFrequency + seconds * LOOK.waveSpeed) *
					LOOK.waveHeight;
			for (let x = left; x < right; x += LAYOUT.surfaceStep) {
				const next = x + LAYOUT.surfaceStep;
				field.line(
					FieldLayer.Light,
					[x, wave(x), next, wave(next)],
					LOOK.waveWidth,
					LOOK.waveAmount * presence
				);
			}
		}
		field.rect(
			FieldLayer.Structure,
			[
				poolLeft + LAYOUT.poolFlashInset,
				poolTop + LAYOUT.poolFlashInset,
				poolRight - LAYOUT.poolFlashInset,
				poolBottom - LAYOUT.poolFlashInset,
			],
			LOOK.flashAmount * pool.flash,
			LOOK.flashSoftness
		);
		for (const tick of ticks) {
			field.rect(
				FieldLayer.Structure,
				tick.bounds,
				LOOK.tickAmount * tick.on * presence,
				LOOK.tickSoftness
			);
		}
		field.draw();
	}

	return { timeline, render, stillMs: TIMING.still };
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimeline, utils } from 'animejs';
import { type FieldBounds, FieldLayer, type LightField } from './light-field';
import type { SceneRun } from './stage-config';

const RANDOM_DECIMALS = 4;
const HALF = 0.5;

const GRID = {
	seed: 7,
	columns: 9,
	rows: 6,
	left: 50,
	top: 48,
	stepX: 68,
	stepY: 80,
	jitter: 34,
	emptyChance: 0.38,
	fitChance: 0.7,
	halfSizes: [5, 7, 9],
} as const;

const REQUESTS = [
	[300, 240],
	[180, 330],
	[450, 170],
	[380, 360],
] as const;

const REACH = {
	limit: 190,
	nearest: 48,
	ring: 460,
	ringFade: 560,
	hitWidth: 22,
	lockRamp: 36,
} as const;

const TIMING = {
	arrive: 500,
	limitAt: 300,
	limit: 700,
	spreadAt: 700,
	spread: 3400,
	ringRise: 300,
	ringFall: 3100,
	beamAt: 2500,
	beam: 900,
	leaveAt: 5600,
	leave: 900,
	rest: 300,
	still: 4200,
} as const;

const LOOK = {
	ambient: 0.08,
	limitWidth: 1.4,
	limitAmount: 0.42,
	limitDashes: 72,
	fitting: 0.5,
	tooSmall: 0.28,
	machineSoftness: 2.5,
	hitAmount: 0.6,
	hitSoftness: 3,
	lockAmount: 0.62,
	lockSoftness: 2,
	lockGlowRadius: 30,
	lockGlow: 0.3,
	waveWidth: 10,
	waveAmount: 0.5,
	echoScale: 0.82,
	echoWidth: 6,
	echoAmount: 0.18,
	beamWidth: 2,
	beamAmount: 0.7,
	pointRadius: 6,
	pointAmount: 1.8,
	haloRadius: 20,
	haloAmount: 0.35,
	haloBase: 0.8,
	haloPulse: 0.2,
	haloSpeed: 3,
} as const;

function placeMachines() {
	const random = utils.createSeededRandom(GRID.seed);
	const unit = () => random(0, 1, RANDOM_DECIMALS);
	return Array.from({ length: GRID.rows * GRID.columns }).flatMap((_, slot) => {
		if (unit() < GRID.emptyChance) return [];
		const x =
			GRID.left +
			(slot % GRID.columns) * GRID.stepX +
			(unit() - HALF) * GRID.jitter;
		const y =
			GRID.top +
			Math.floor(slot / GRID.columns) * GRID.stepY +
			(unit() - HALF) * GRID.jitter;
		const half = GRID.halfSizes[random(0, GRID.halfSizes.length - 1)];
		const bounds: FieldBounds = [x - half, y - half, x + half, y + half];
		return [{ x, y, bounds, fits: unit() < GRID.fitChance }];
	});
}

export function createMarketplaceScene(field: LightField): SceneRun {
	const machines = placeMachines();
	const state = {
		x: 0,
		y: 0,
		chosen: -1,
		point: 0,
		limit: 0,
		radius: 0,
		wave: 0,
		beam: 0,
		presence: 1,
	};
	let request = 0;

	function choose() {
		const [x, y] = REQUESTS[request % REQUESTS.length];
		request += 1;
		state.x = x;
		state.y = y;
		state.chosen = -1;
		let best = Number.POSITIVE_INFINITY;
		machines.forEach((machine, index) => {
			const distance = Math.hypot(machine.x - x, machine.y - y);
			if (
				machine.fits &&
				distance < REACH.limit &&
				distance > REACH.nearest &&
				distance < best
			) {
				best = distance;
				state.chosen = index;
			}
		});
	}

	choose();

	const timeline = createTimeline({
		loop: true,
		autoplay: false,
		loopDelay: TIMING.rest,
		onLoop: choose,
	})
		.add(
			state,
			{
				point: [0, 1],
				presence: [0, 1],
				duration: TIMING.arrive,
				ease: 'outQuad',
			},
			0
		)
		.add(
			state,
			{ limit: [0, 1], duration: TIMING.limit, ease: 'outQuad' },
			TIMING.limitAt
		)
		.add(
			state,
			{ radius: [0, REACH.ring], duration: TIMING.spread, ease: 'outSine' },
			TIMING.spreadAt
		)
		.add(
			state,
			{
				wave: [
					{ from: 0, to: 1, duration: TIMING.ringRise },
					{ to: 0, duration: TIMING.ringFall, ease: 'inQuad' },
				],
			},
			TIMING.spreadAt
		)
		.add(
			state,
			{ beam: [0, 1], duration: TIMING.beam, ease: 'inOutQuad' },
			TIMING.beamAt
		)
		.add(
			state,
			{
				presence: [1, 0],
				limit: [1, 0],
				duration: TIMING.leave,
				ease: 'inQuad',
			},
			TIMING.leaveAt
		);

	function render(seconds: number) {
		const { x, y, presence } = state;
		const fade = 1 - state.radius / REACH.ringFade;
		field.clear();
		field.ambient(seconds, LOOK.ambient);
		field.ring(
			FieldLayer.Structure,
			x,
			y,
			REACH.limit,
			LOOK.limitWidth,
			LOOK.limitAmount * state.limit * presence,
			LOOK.limitDashes
		);
		machines.forEach((machine, index) => {
			const distance = Math.hypot(machine.x - x, machine.y - y);
			field.rect(
				FieldLayer.Structure,
				machine.bounds,
				machine.fits ? LOOK.fitting : LOOK.tooSmall,
				LOOK.machineSoftness
			);
			if (machine.fits && distance < REACH.limit) {
				const hit =
					Math.exp(-(((distance - state.radius) / REACH.hitWidth) ** 2)) *
					state.wave;
				field.rect(
					FieldLayer.Light,
					machine.bounds,
					hit * LOOK.hitAmount,
					LOOK.hitSoftness
				);
			}
			if (index !== state.chosen) return;
			const lock =
				utils.clamp((state.radius - distance) / REACH.lockRamp, 0, 1) *
				presence;
			field.rect(
				FieldLayer.Light,
				machine.bounds,
				LOOK.lockAmount * lock,
				LOOK.lockSoftness
			);
			field.blob(
				FieldLayer.Light,
				machine.x,
				machine.y,
				LOOK.lockGlowRadius,
				LOOK.lockGlow * lock
			);
			field.line(
				FieldLayer.Light,
				[x, y, machine.x, machine.y],
				LOOK.beamWidth,
				LOOK.beamAmount * presence,
				0,
				state.beam
			);
		});
		field.ring(
			FieldLayer.Light,
			x,
			y,
			state.radius,
			LOOK.waveWidth,
			LOOK.waveAmount * state.wave * fade
		);
		field.ring(
			FieldLayer.Light,
			x,
			y,
			state.radius * LOOK.echoScale,
			LOOK.echoWidth,
			LOOK.echoAmount * state.wave * fade
		);
		field.blob(
			FieldLayer.Structure,
			x,
			y,
			LOOK.pointRadius,
			LOOK.pointAmount * state.point * presence
		);
		field.blob(
			FieldLayer.Light,
			x,
			y,
			LOOK.haloRadius,
			LOOK.haloAmount *
				state.point *
				presence *
				(LOOK.haloBase + LOOK.haloPulse * Math.sin(seconds * LOOK.haloSpeed))
		);
		field.draw();
	}

	return { timeline, render, stillMs: TIMING.still };
}

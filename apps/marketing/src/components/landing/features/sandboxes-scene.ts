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
import type { SceneRun } from './stage-config';

const HALF = 0.5;

const LAYOUT = {
	boxLefts: [56, 245, 434],
	boxWidth: 156,
	boxTop: 70,
	boxBottom: 250,
	boxInset: 6,
	flashInset: 8,
	trayY: 330,
	trayLeft: 40,
	trayRight: 606,
	tileCount: 6,
	tileLeft: 96,
	tileStep: 92,
	tileY: 380,
	tileHalf: 14,
	tileFrameHalf: 18,
	tileCoreHalf: 8,
	ghostInset: 10,
} as const;

const SNAPSHOTS = [
	{ box: 0, tile: 0, at: 2000 },
	{ box: 2, tile: 1, at: 3600 },
] as const;

const RESTORE = { box: 1, tile: 0, stopAt: 5200, closeAt: 5600, at: 6600 };

const TIMING = {
	open: 900,
	openStagger: 220,
	flashRise: 140,
	flashFall: 700,
	ghostRise: 120,
	ghostHold: 900,
	ghostFall: 200,
	tileAt: 1000,
	tile: 400,
	stop: 700,
	reopenAt: 900,
	reopen: 700,
	restoreFlash: 0.7,
	restoreFlashFall: 600,
	closeAt: 10200,
	close: 900,
	rest: 600,
	still: 4800,
} as const;

const LOOK = {
	ambient: 0.08,
	trayWidth: 0.8,
	trayAmount: 0.28,
	tileAmount: 0.16,
	tileSoftness: 2,
	tileFrameWidth: 1.6,
	tileFrameAmount: 0.55,
	tileLight: 0.42,
	tileLightSoftness: 3,
	frameWidth: 2,
	frameAmount: 0.62,
	driftSpeed: 0.9,
	driftPhase: 2.1,
	driftX: 40,
	driftY: 52,
	driftYRate: 1.3,
	coreRadius: 34,
	coreAmount: 0.75,
	echoRateX: 0.7,
	echoRateY: 0.9,
	echoX: 30,
	echoY: 40,
	echoRadius: 22,
	echoAmount: 0.5,
	flashAmount: 0.85,
	flashSoftness: 4,
	ghostFrameWidth: 1.6,
	ghostFrameAmount: 0.5,
	ghostLight: 0.3,
	ghostSoftness: 4,
	visible: 0.01,
} as const;

function tileBounds(x: number, half: number): FieldBounds {
	return [x - half, LAYOUT.tileY - half, x + half, LAYOUT.tileY + half];
}

export function createSandboxesScene(field: LightField): SceneRun {
	const boxes = LAYOUT.boxLefts.map((left) => ({
		bounds: [
			left,
			LAYOUT.boxTop,
			left + LAYOUT.boxWidth,
			LAYOUT.boxBottom,
		] as FieldBounds,
		open: 0,
		work: 0,
		flash: 0,
	}));
	const tiles = Array.from({ length: LAYOUT.tileCount }, (_, index) => ({
		x: LAYOUT.tileLeft + index * LAYOUT.tileStep,
		on: 0,
	}));
	const ghost = { box: 0, tile: 0, amount: 0, progress: 0 };
	const ghostKeyframes = [
		{ to: 1, duration: TIMING.ghostRise },
		{ to: 1, duration: TIMING.ghostHold },
		{ to: 0, duration: TIMING.ghostFall },
	];
	const ghostDuration = TIMING.ghostRise + TIMING.ghostHold + TIMING.ghostFall;

	const timeline = createTimeline({
		loop: true,
		autoplay: false,
		loopDelay: TIMING.rest,
	}).add(
		boxes,
		{
			open: [0, 1],
			work: [0, 1],
			duration: TIMING.open,
			delay: stagger(TIMING.openStagger),
			ease: 'outQuad',
		},
		0
	);

	for (const snapshot of SNAPSHOTS) {
		timeline
			.add(
				boxes[snapshot.box],
				{
					flash: [
						{ to: 1, duration: TIMING.flashRise },
						{ to: 0, duration: TIMING.flashFall },
					],
				},
				snapshot.at
			)
			.set(ghost, { box: snapshot.box, tile: snapshot.tile }, snapshot.at)
			.add(
				ghost,
				{
					amount: ghostKeyframes,
					progress: [0, 1],
					duration: ghostDuration,
					ease: 'inOutCubic',
				},
				snapshot.at
			)
			.add(
				tiles[snapshot.tile],
				{ on: [0, 1], duration: TIMING.tile, ease: 'outQuad' },
				snapshot.at + TIMING.tileAt
			);
	}

	timeline
		.add(
			boxes[RESTORE.box],
			{ work: 0, duration: TIMING.stop, ease: 'inQuad' },
			RESTORE.stopAt
		)
		.add(
			boxes[RESTORE.box],
			{ open: 0, duration: TIMING.stop, ease: 'inQuad' },
			RESTORE.closeAt
		)
		.set(ghost, { box: RESTORE.box, tile: RESTORE.tile }, RESTORE.at)
		.add(
			ghost,
			{
				amount: ghostKeyframes,
				progress: [1, 0],
				duration: ghostDuration,
				ease: 'inOutCubic',
			},
			RESTORE.at
		)
		.add(
			boxes[RESTORE.box],
			{
				open: 1,
				work: 1,
				flash: [
					{ to: TIMING.restoreFlash, duration: TIMING.flashRise },
					{ to: 0, duration: TIMING.restoreFlashFall },
				],
				duration: TIMING.reopen,
				ease: 'outQuad',
			},
			RESTORE.at + TIMING.reopenAt
		)
		.add(
			boxes,
			{ open: 0, work: 0, duration: TIMING.close, ease: 'inQuad' },
			TIMING.closeAt
		)
		.add(
			tiles,
			{ on: 0, duration: TIMING.close, ease: 'inQuad' },
			TIMING.closeAt
		);

	function render(seconds: number) {
		field.clear();
		field.ambient(seconds, LOOK.ambient);
		field.line(
			FieldLayer.Structure,
			[LAYOUT.trayLeft, LAYOUT.trayY, LAYOUT.trayRight, LAYOUT.trayY],
			LOOK.trayWidth,
			LOOK.trayAmount
		);
		for (const tile of tiles) {
			field.rect(
				FieldLayer.Structure,
				tileBounds(tile.x, LAYOUT.tileHalf),
				LOOK.tileAmount,
				LOOK.tileSoftness
			);
			field.frame(
				FieldLayer.Structure,
				tileBounds(tile.x, LAYOUT.tileFrameHalf),
				LOOK.tileFrameWidth,
				LOOK.tileFrameAmount * tile.on
			);
			field.rect(
				FieldLayer.Light,
				tileBounds(tile.x, LAYOUT.tileCoreHalf),
				LOOK.tileLight * tile.on,
				LOOK.tileLightSoftness
			);
		}
		boxes.forEach((box, index) => {
			const [left, top, right, bottom] = box.bounds;
			const clip: FieldBounds = [
				left + LAYOUT.boxInset,
				top + LAYOUT.boxInset,
				right - LAYOUT.boxInset,
				bottom - LAYOUT.boxInset,
			];
			const x = (left + right) * HALF;
			const y = (top + bottom) * HALF;
			const phase = seconds * LOOK.driftSpeed + index * LOOK.driftPhase;
			field.frame(
				FieldLayer.Structure,
				box.bounds,
				LOOK.frameWidth,
				LOOK.frameAmount * box.open
			);
			field.blob(
				FieldLayer.Light,
				x + Math.sin(phase) * LOOK.driftX,
				y + Math.cos(phase * LOOK.driftYRate) * LOOK.driftY,
				LOOK.coreRadius,
				LOOK.coreAmount * box.work,
				clip
			);
			field.blob(
				FieldLayer.Light,
				x + Math.cos(phase * LOOK.echoRateX) * LOOK.echoX,
				y + Math.sin(phase * LOOK.echoRateY) * LOOK.echoY,
				LOOK.echoRadius,
				LOOK.echoAmount * box.work,
				clip
			);
			field.rect(
				FieldLayer.Structure,
				[
					left + LAYOUT.flashInset,
					top + LAYOUT.flashInset,
					right - LAYOUT.flashInset,
					bottom - LAYOUT.flashInset,
				],
				LOOK.flashAmount * box.flash,
				LOOK.flashSoftness
			);
		});
		if (ghost.amount > LOOK.visible) {
			const [boxLeft, boxTop, boxRight, boxBottom] = boxes[ghost.box].bounds;
			const [tileLeft, tileTop, tileRight, tileBottom] = tileBounds(
				tiles[ghost.tile].x,
				LAYOUT.tileFrameHalf
			);
			const step = ghost.progress;
			const left = boxLeft + (tileLeft - boxLeft) * step;
			const top = boxTop + (tileTop - boxTop) * step;
			const right = boxRight + (tileRight - boxRight) * step;
			const bottom = boxBottom + (tileBottom - boxBottom) * step;
			field.frame(
				FieldLayer.Structure,
				[left, top, right, bottom],
				LOOK.ghostFrameWidth,
				LOOK.ghostFrameAmount * ghost.amount
			);
			field.rect(
				FieldLayer.Light,
				[
					left + LAYOUT.ghostInset,
					top + LAYOUT.ghostInset,
					right - LAYOUT.ghostInset,
					bottom - LAYOUT.ghostInset,
				],
				LOOK.ghostLight * ghost.amount,
				LOOK.ghostSoftness
			);
		}
		field.draw();
	}

	return { timeline, render, stillMs: TIMING.still };
}

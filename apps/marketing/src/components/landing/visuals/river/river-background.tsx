/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ShaderBackdrop } from '../webgl/shader-backdrop';
import { createShaderScene } from '../webgl/shader-scene';
import { createRippleField, type Projection } from './ripple-field';
import {
	CLIFF_BASE_BELOW_HORIZON,
	RIPPLE,
	RIVER_STAGE_ATTRIBUTE,
	SCENE,
	WATERFALL_FOOT_ATTRIBUTE,
} from './river-config';
import { riverFragmentShader, riverUniformNames } from './river-shader';

const MILLISECONDS_PER_SECOND = 1000;
const STILL_FRAME_SECONDS = 12;
const DEFAULT_HORIZON = 0.8;

function measureHorizon(canvas: HTMLCanvasElement, foot: Element | null) {
	if (!foot) return DEFAULT_HORIZON;
	const canvasBounds = canvas.getBoundingClientRect();
	const footBounds = foot.getBoundingClientRect();
	if (canvasBounds.height <= 0) return DEFAULT_HORIZON;
	const footCenter = footBounds.top + footBounds.height / 2;
	const footHeight = 1 - (footCenter - canvasBounds.top) / canvasBounds.height;
	return footHeight + CLIFF_BASE_BELOW_HORIZON;
}

const STAGE_SELECTOR = `[${RIVER_STAGE_ATTRIBUTE}]`;
const FOOT_SELECTOR = `[${WATERFALL_FOOT_ATTRIBUTE}]`;

function sceneOffset(width: number) {
	return width >= SCENE.wideMinimumWidth ? SCENE.wideOffset : 0;
}

function createRiverScene(canvas: HTMLCanvasElement, reducedMotion: boolean) {
	const section = canvas.closest<HTMLElement>(STAGE_SELECTOR);
	const foot = section?.querySelector(FOOT_SELECTOR) ?? null;
	const ripples = createRippleField();
	const projection: Projection = {
		horizon: DEFAULT_HORIZON,
		aspect: 1,
		offset: 0,
	};
	let lastAmbientSeconds = 0;
	let frameSeconds = STILL_FRAME_SECONDS;

	const scene = createShaderScene({
		canvas,
		fragmentShader: riverFragmentShader,
		uniformNames: riverUniformNames,
		onResize: (size, program) => {
			projection.horizon = measureHorizon(canvas, foot);
			projection.aspect = Math.max(
				size.width / size.height,
				SCENE.minimumAspect
			);
			projection.offset = sceneOffset(canvas.getBoundingClientRect().width);
			program.uniform1f('u_horizon', projection.horizon);
			program.uniform1f('u_offset', projection.offset);
			program.uniform4fv('u_ripples', ripples.data);
		},
		onFrame: (seconds, program) => {
			frameSeconds = seconds;
			if (
				!reducedMotion &&
				(seconds - lastAmbientSeconds) * MILLISECONDS_PER_SECOND >=
					RIPPLE.ambientIntervalMs
			) {
				lastAmbientSeconds = seconds;
				ripples.addAmbient(seconds);
			}
			program.uniform4fv('u_ripples', ripples.data);
		},
	});
	if (!scene) return null;

	const onPointerDown = (event: PointerEvent) => {
		const bounds = canvas.getBoundingClientRect();
		ripples.addAtScreen(
			{
				x: (event.clientX - bounds.left) / bounds.width,
				y: 1 - (event.clientY - bounds.top) / bounds.height,
			},
			projection,
			frameSeconds,
			RIPPLE.clickStrength
		);
	};
	if (!reducedMotion) section?.addEventListener('pointerdown', onPointerDown);

	return {
		...scene,
		dispose() {
			section?.removeEventListener('pointerdown', onPointerDown);
			scene.dispose?.();
		},
	};
}

export function RiverBackground() {
	return (
		<ShaderBackdrop
			className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-bg"
			stillSeconds={STILL_FRAME_SECONDS}
			createScene={createRiverScene}
		/>
	);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CanvasSize,
	createFullscreenProgram,
	type FullscreenProgram,
	observeCanvasSize,
	readCssColor,
} from './fullscreen-program';
import { observeVisibility } from './observe-visibility';

const MILLISECONDS_PER_SECOND = 1000;
const SCENE_UNIFORMS = ['u_resolution', 'u_time'] as const;
const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
	antialias: false,
	alpha: false,
};
const CONTEXT_LOST_EVENT = 'webglcontextlost';
const CONTEXT_RESTORED_EVENT = 'webglcontextrestored';

type SceneUniform = (typeof SCENE_UNIFORMS)[number];

export type PaletteEntry<PaletteName extends string> = readonly [
	uniform: PaletteName,
	customProperty: string,
];

export type ShaderSceneOptions<
	Name extends string,
	PaletteName extends string,
> = {
	canvas: HTMLCanvasElement;
	fragmentShader: string;
	uniformNames?: readonly Name[];
	palette: readonly PaletteEntry<PaletteName>[];
	cellSize: number;
	stillFrameSeconds: number | null;
	onResize?: (
		size: CanvasSize,
		program: FullscreenProgram<Name | PaletteName | SceneUniform>
	) => void;
	onFrame?: (
		seconds: number,
		program: FullscreenProgram<Name | PaletteName | SceneUniform>
	) => void;
	onFirstFrame?: () => void;
};

export function startShaderScene<
	Name extends string,
	PaletteName extends string,
>({
	canvas,
	fragmentShader,
	uniformNames = [],
	palette,
	cellSize,
	stillFrameSeconds,
	onResize,
	onFrame,
	onFirstFrame,
}: ShaderSceneOptions<Name, PaletteName>) {
	const colors = palette.map(
		([uniform, customProperty]) =>
			[uniform, readCssColor(customProperty)] as const
	);
	const gl = canvas.getContext('webgl', CONTEXT_ATTRIBUTES);
	if (!gl || colors.some(([, rgb]) => rgb === null)) return null;
	const sceneUniforms = [
		...SCENE_UNIFORMS,
		...uniformNames,
		...palette.map(([uniform]) => uniform),
	];
	const createProgram = () => {
		const created = createFullscreenProgram<Name | PaletteName | SceneUniform>(
			gl,
			fragmentShader,
			sceneUniforms
		);
		if (!created) return null;
		for (const [uniform, rgb] of colors) {
			if (rgb) created.uniform3fv(uniform, rgb);
		}
		return created;
	};
	let program = createProgram();
	if (!program) return null;

	let drawn = false;
	const draw = (seconds: number) => {
		if (!program) return;
		onFrame?.(seconds, program);
		program.uniform1f('u_time', seconds);
		program.draw();
		if (drawn) return;
		drawn = true;
		onFirstFrame?.();
	};

	const applySize = (size: CanvasSize) => {
		if (!program) return;
		gl.viewport(0, 0, size.width, size.height);
		program.uniform2f('u_resolution', size.width, size.height);
		onResize?.(size, program);
		if (stillFrameSeconds !== null) draw(stillFrameSeconds);
	};
	const canvasSize = observeCanvasSize(canvas, cellSize, applySize);
	const visibility = observeVisibility(canvas.closest('section') ?? canvas);

	let frame = 0;
	const loop = (timestamp: number) => {
		if (canvasSize.current() && (!drawn || visibility.current())) {
			draw(timestamp / MILLISECONDS_PER_SECOND);
		}
		frame = requestAnimationFrame(loop);
	};
	const startLoop = () => {
		if (stillFrameSeconds === null) frame = requestAnimationFrame(loop);
	};
	startLoop();

	const handleContextLost = (event: Event) => {
		event.preventDefault();
		cancelAnimationFrame(frame);
		program = null;
	};
	const handleContextRestored = () => {
		program = createProgram();
		if (!program) return;
		const size = canvasSize.current();
		if (size) applySize(size);
		startLoop();
	};
	canvas.addEventListener(CONTEXT_LOST_EVENT, handleContextLost);
	canvas.addEventListener(CONTEXT_RESTORED_EVENT, handleContextRestored);

	return {
		redraw: () => {
			if (stillFrameSeconds !== null && canvasSize.current()) {
				draw(stillFrameSeconds);
			}
		},
		dispose: () => {
			cancelAnimationFrame(frame);
			canvas.removeEventListener(CONTEXT_LOST_EVENT, handleContextLost);
			canvas.removeEventListener(CONTEXT_RESTORED_EVENT, handleContextRestored);
			canvasSize.dispose();
			visibility.dispose();
			program?.dispose();
		},
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { startPowerOnReveal } from '@/components/landing/visuals/dither-reveal';
import {
	DITHER_PALETTE,
	type DitherPaletteUniform,
} from '@/components/landing/visuals/dither-style';
import {
	type CanvasSize,
	createFullscreenProgram,
	type FullscreenProgram,
	observeCanvasSize,
	readCssColor,
} from './fullscreen-program';
import { observeVisibility } from './observe-visibility';
import { observeScrollProgress, ScrollProgressMode } from './scroll-progress';

const MILLISECONDS_PER_SECOND = 1000;
const SCENE_UNIFORMS = [
	'u_resolution',
	'u_time',
	'u_reveal',
	'u_progress',
] as const;

function setupNothing() {
	return () => undefined;
}

type SceneUniform = (typeof SCENE_UNIFORMS)[number] | DitherPaletteUniform;

export type SceneProgram<Name extends string> = FullscreenProgram<
	Name | SceneUniform
>;

export type ShaderSceneOptions<Name extends string> = {
	canvas: HTMLCanvasElement;
	fragmentShader: string;
	uniformNames?: readonly Name[];
	stillFrameSeconds: number | null;
	progressMode?: ScrollProgressMode;
	setup?: (gl: WebGLRenderingContext) => (() => void) | null;
	onResize?: (size: CanvasSize, program: SceneProgram<Name>) => void;
	onFrame?: (seconds: number, program: SceneProgram<Name>) => void;
	onFirstFrame?: () => void;
};

export function startShaderScene<Name extends string>({
	canvas,
	fragmentShader,
	uniformNames = [],
	stillFrameSeconds,
	progressMode = ScrollProgressMode.Traverse,
	setup = setupNothing,
	onResize,
	onFrame,
	onFirstFrame,
}: ShaderSceneOptions<Name>) {
	const colors = DITHER_PALETTE.map(
		([uniform, customProperty]) =>
			[uniform, readCssColor(customProperty)] as const
	);
	const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
	const program = gl
		? createFullscreenProgram<Name | SceneUniform>(gl, fragmentShader, [
				...SCENE_UNIFORMS,
				...uniformNames,
				...DITHER_PALETTE.map(([uniform]) => uniform),
			])
		: null;
	const teardown = gl && program ? setup(gl) : null;
	if (!(gl && program && teardown) || colors.some(([, rgb]) => rgb === null)) {
		teardown?.();
		program?.dispose();
		return null;
	}

	for (const [uniform, rgb] of colors) {
		if (rgb) program.uniform3fv(uniform, rgb);
	}

	const section = canvas.closest('section') ?? canvas;
	const visibility = observeVisibility(section);
	const stopReveal = startPowerOnReveal(
		canvas,
		stillFrameSeconds !== null,
		(reveal) => program.uniform1f('u_reveal', reveal)
	);

	let drawn = false;
	const draw = (seconds: number) => {
		onFrame?.(seconds, program);
		program.uniform1f('u_time', seconds);
		program.draw();
		if (drawn) return;
		drawn = true;
		onFirstFrame?.();
	};

	const canvasSize = observeCanvasSize(canvas, (size) => {
		gl.viewport(0, 0, size.width, size.height);
		program.uniform2f('u_resolution', size.width, size.height);
		onResize?.(size, program);
		if (stillFrameSeconds !== null) draw(stillFrameSeconds);
	});

	const redraw = () => {
		if (stillFrameSeconds !== null && canvasSize.current()) {
			draw(stillFrameSeconds);
		}
	};

	const scrollProgress = observeScrollProgress(
		section,
		progressMode,
		(progress) => {
			program.uniform1f('u_progress', progress);
			redraw();
		}
	);

	let frame = 0;
	if (stillFrameSeconds === null) {
		const loop = (timestamp: number) => {
			if (canvasSize.current() && (!drawn || visibility.current())) {
				draw(timestamp / MILLISECONDS_PER_SECOND);
			}
			frame = requestAnimationFrame(loop);
		};
		frame = requestAnimationFrame(loop);
	}

	return {
		redraw,
		dispose: () => {
			cancelAnimationFrame(frame);
			stopReveal();
			canvasSize.dispose();
			visibility.dispose();
			scrollProgress.dispose();
			teardown();
			program.dispose();
		},
	};
}

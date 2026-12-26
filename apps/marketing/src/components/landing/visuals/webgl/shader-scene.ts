/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DITHER_PALETTE,
	type DitherPaletteUniform,
} from '@/components/landing/visuals/dither-style';
import {
	type CanvasSize,
	createFullscreenProgram,
	type FullscreenProgram,
	readCssColor,
} from './fullscreen-program';
import type { CellScene } from './scene-player';

const SCENE_UNIFORMS = ['u_resolution', 'u_time'] as const;
const CONTEXT_ATTRIBUTES: WebGLContextAttributes = {
	antialias: false,
	alpha: false,
};
const CONTEXT_LOST_EVENT = 'webglcontextlost';
const CONTEXT_RESTORED_EVENT = 'webglcontextrestored';

type SceneUniform = (typeof SCENE_UNIFORMS)[number] | DitherPaletteUniform;

type SceneProgram<Name extends string> = FullscreenProgram<Name | SceneUniform>;

type ShaderSceneOptions<Name extends string> = {
	canvas: HTMLCanvasElement;
	fragmentShader: string;
	uniformNames?: readonly Name[];
	onResize?: (size: CanvasSize, program: SceneProgram<Name>) => void;
	onFrame?: (seconds: number, program: SceneProgram<Name>) => void;
};

export function createShaderScene<Name extends string>({
	canvas,
	fragmentShader,
	uniformNames = [],
	onResize,
	onFrame,
}: ShaderSceneOptions<Name>): CellScene | null {
	const colors = DITHER_PALETTE.flatMap(([uniform, customProperty]) => {
		const rgb = readCssColor(customProperty);
		return rgb ? [[uniform, rgb] as const] : [];
	});
	if (colors.length !== DITHER_PALETTE.length) return null;
	const gl = canvas.getContext('webgl', CONTEXT_ATTRIBUTES);
	if (!gl) return null;

	let program: SceneProgram<Name> | null = null;
	let size: CanvasSize | null = null;

	const applySize = (current: SceneProgram<Name>, next: CanvasSize) => {
		gl.viewport(0, 0, next.width, next.height);
		current.uniform2f('u_resolution', next.width, next.height);
		onResize?.(next, current);
	};

	const build = () => {
		const built = createFullscreenProgram<Name | SceneUniform>(
			gl,
			fragmentShader,
			[
				...SCENE_UNIFORMS,
				...uniformNames,
				...DITHER_PALETTE.map(([uniform]) => uniform),
			]
		);
		program = built;
		if (!built) return false;
		for (const [uniform, rgb] of colors) built.uniform3fv(uniform, rgb);
		if (size) applySize(built, size);
		return true;
	};

	const lose = (event: Event) => {
		event.preventDefault();
		program = null;
	};

	if (!build()) return null;
	canvas.addEventListener(CONTEXT_LOST_EVENT, lose);
	canvas.addEventListener(CONTEXT_RESTORED_EVENT, build);

	return {
		resize(width, height) {
			size = { width, height };
			if (program) applySize(program, size);
		},
		render(seconds) {
			if (!program) return;
			onFrame?.(seconds, program);
			program.uniform1f('u_time', seconds);
			program.draw();
		},
		dispose() {
			canvas.removeEventListener(CONTEXT_LOST_EVENT, lose);
			canvas.removeEventListener(CONTEXT_RESTORED_EVENT, build);
			program?.dispose();
			program = null;
		},
	};
}

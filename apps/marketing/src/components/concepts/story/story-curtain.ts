/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DITHER_STYLE } from '@/components/landing/visuals/dither-style';
import {
	createFullscreenProgram,
	observeCanvasSize,
	type RgbColor,
	readCssColor,
} from '@/components/landing/visuals/webgl/fullscreen-program';
import { CURTAIN_COLOR_TOKEN, CURTAIN_EDGE_TOKEN } from './story-config';
import {
	storyCurtainFragmentShader,
	storyCurtainUniformNames,
} from './story-curtain-shader';

export type CurtainColor = keyof typeof CURTAIN_COLOR_TOKEN;

export type CurtainFrame = {
	phase: number;
	color: CurtainColor;
	shelf: Float32Array;
	shelfStrength: number;
};

export function startStoryCurtain(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext('webgl', {
		alpha: true,
		antialias: false,
		premultipliedAlpha: true,
	});
	const ink = readCssColor(CURTAIN_COLOR_TOKEN.ink);
	const slab = readCssColor(CURTAIN_COLOR_TOKEN.slab);
	const inkEdge = readCssColor(CURTAIN_EDGE_TOKEN.ink);
	const slabEdge = readCssColor(CURTAIN_EDGE_TOKEN.slab);
	const program = gl
		? createFullscreenProgram(
				gl,
				storyCurtainFragmentShader,
				storyCurtainUniformNames
			)
		: null;
	if (!(gl && program && ink && slab && inkEdge && slabEdge)) {
		program?.dispose();
		return null;
	}
	const colors: Record<CurtainColor, RgbColor> = { ink, slab };
	const edges: Record<CurtainColor, RgbColor> = {
		ink: inkEdge,
		slab: slabEdge,
	};
	program.uniform3fv('u_ink', ink);

	let latest: CurtainFrame | null = null;
	const draw = (frame: CurtainFrame) => {
		latest = frame;
		if (!size.current()) return;
		program.uniform1f('u_phase', frame.phase);
		program.uniform3fv('u_color', colors[frame.color]);
		program.uniform3fv('u_edge', edges[frame.color]);
		program.uniform4fv('u_shelf', frame.shelf);
		program.uniform1f('u_shelfStrength', frame.shelfStrength);
		program.draw();
	};
	const size = observeCanvasSize(canvas, DITHER_STYLE.cellSize, (next) => {
		gl.viewport(0, 0, next.width, next.height);
		program.uniform2f('u_resolution', next.width, next.height);
		if (latest) draw(latest);
	});

	return {
		draw,
		dispose: () => {
			size.dispose();
			program.dispose();
		},
	};
}

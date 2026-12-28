/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ditherCell, watchPixelRatio } from './dither-cell';
import { FULLSCREEN_VERTEX_SHADER } from './glsl-chunks';

const FULLSCREEN_QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const QUAD_VERTEX_COUNT = 4;
const POSITION_COMPONENTS = 2;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const COLOR_CHANNEL_MAX = 255;
const HEX_RADIX = 16;
const RED_CHANNEL = [1, 3] as const;
const GREEN_CHANNEL = [3, 5] as const;
const BLUE_CHANNEL = [5, 7] as const;
const SHADER_COMPILE_STAGE = 'shader compile';
const PROGRAM_LINK_STAGE = 'program link';

type RgbColor = readonly [number, number, number];

export type FullscreenProgram<Name extends string> = {
	uniform1f: (name: Name, value: number) => void;
	uniform2f: (name: Name, x: number, y: number) => void;
	uniform3fv: (name: Name, value: RgbColor) => void;
	uniform4fv: (name: Name, value: Float32Array) => void;
	draw: () => void;
	dispose: () => void;
};

export type CanvasSize = {
	width: number;
	height: number;
};

function reportGlFailure(
	gl: WebGLRenderingContext,
	stage: string,
	log: string | null
) {
	if (gl.isContextLost()) return;
	reportError(new Error(`WebGL ${stage} failed: ${log ?? ''}`));
}

function compileShader(
	gl: WebGLRenderingContext,
	type: number,
	source: string
) {
	const shader = gl.createShader(type);
	if (!shader) return null;
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
	reportGlFailure(gl, SHADER_COMPILE_STAGE, gl.getShaderInfoLog(shader));
	gl.deleteShader(shader);
	return null;
}

export function createFullscreenProgram<Name extends string>(
	gl: WebGLRenderingContext,
	fragmentSource: string,
	uniformNames: readonly Name[]
): FullscreenProgram<Name> | null {
	const vertex = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER);
	const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
	const program = gl.createProgram();
	const release = () => {
		gl.deleteProgram(program);
		gl.deleteShader(vertex);
		gl.deleteShader(fragment);
	};
	if (!(vertex && fragment && program)) {
		release();
		return null;
	}
	gl.attachShader(program, vertex);
	gl.attachShader(program, fragment);
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		reportGlFailure(gl, PROGRAM_LINK_STAGE, gl.getProgramInfoLog(program));
		release();
		return null;
	}
	const buffer = gl.createBuffer();
	if (!buffer) {
		release();
		return null;
	}
	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_QUAD, gl.STATIC_DRAW);
	const position = gl.getAttribLocation(program, 'a_position');
	gl.enableVertexAttribArray(position);
	gl.vertexAttribPointer(position, POSITION_COMPONENTS, gl.FLOAT, false, 0, 0);
	const uniforms = new Map(
		uniformNames.map((name) => [name, gl.getUniformLocation(program, name)])
	);
	const location = (name: Name) => uniforms.get(name) ?? null;
	return {
		uniform1f: (name, value) => gl.uniform1f(location(name), value),
		uniform2f: (name, x, y) => gl.uniform2f(location(name), x, y),
		uniform3fv: (name, value) => gl.uniform3fv(location(name), value),
		uniform4fv: (name, value) => gl.uniform4fv(location(name), value),
		draw: () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, QUAD_VERTEX_COUNT),
		dispose: () => {
			gl.deleteBuffer(buffer);
			release();
		},
	};
}

export function observeCanvasSize(
	canvas: HTMLCanvasElement,
	onResize?: (size: CanvasSize) => void,
	cellMultiple = 1
) {
	const container = canvas.parentElement ?? canvas;
	let size: CanvasSize | null = null;
	let cellPixels = 0;
	const measure = () => {
		const bounds = container.getBoundingClientRect();
		if (bounds.width <= 0 || bounds.height <= 0) {
			size = null;
			return;
		}
		const cell = ditherCell(cellMultiple);
		const width = Math.ceil(bounds.width / cell.cssPixels);
		const height = Math.ceil(bounds.height / cell.cssPixels);
		if (
			size?.width === width &&
			size.height === height &&
			cellPixels === cell.cssPixels
		) {
			return;
		}
		cellPixels = cell.cssPixels;
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}
		canvas.style.width = `${width * cell.cssPixels}px`;
		canvas.style.height = `${height * cell.cssPixels}px`;
		size = { width, height };
		onResize?.(size);
	};
	const observer = new ResizeObserver(measure);
	observer.observe(container);
	const stopWatchingPixelRatio = watchPixelRatio(measure);
	measure();
	return {
		current: () => size,
		dispose: () => {
			observer.disconnect();
			stopWatchingPixelRatio();
		},
	};
}

function readChannel(hex: string, [start, end]: readonly [number, number]) {
	return Number.parseInt(hex.slice(start, end), HEX_RADIX) / COLOR_CHANNEL_MAX;
}

function parseHexColor(value: string): RgbColor | null {
	const hex = value.trim();
	if (!HEX_COLOR_PATTERN.test(hex)) return null;
	return [
		readChannel(hex, RED_CHANNEL),
		readChannel(hex, GREEN_CHANNEL),
		readChannel(hex, BLUE_CHANNEL),
	];
}

export function readCssColor(
	customProperty: string,
	element: Element = document.documentElement
) {
	return parseHexColor(
		getComputedStyle(element).getPropertyValue(customProperty)
	);
}

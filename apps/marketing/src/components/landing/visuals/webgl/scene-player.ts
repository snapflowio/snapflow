/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimer } from 'animejs';
import { SCENE_FIELD_PART } from '@/components/landing/visuals/scenes';
import { observeCanvasSize } from '@/components/landing/visuals/webgl/fullscreen-program';

const MS_PER_SECOND = 1000;
const CONTEXT_RESTORED_EVENTS = [
	'webglcontextrestored',
	'contextrestored',
] as const;

export type CellScene = {
	resize(columns: number, rows: number): void;
	render(seconds: number): void;
	play?(): void;
	pause?(): void;
	still?(): void;
	dispose?(): void;
};

export type ScenePlayerOptions = {
	stillSeconds: number;
	startSeconds?: number;
	frameRate?: number;
	onFirstRender?: () => void;
};

export function scenePart(root: HTMLElement, part: string) {
	return root.querySelector<HTMLCanvasElement>(`[data-part="${part}"]`);
}

export function createScenePlayer(
	canvas: HTMLCanvasElement,
	scene: CellScene,
	{
		stillSeconds,
		startSeconds = stillSeconds,
		frameRate,
		onFirstRender,
	}: ScenePlayerOptions
) {
	let seconds = startSeconds;
	let rendered = false;
	const draw = () => {
		scene.render(seconds);
		if (rendered) return;
		rendered = true;
		onFirstRender?.();
	};
	const size = observeCanvasSize(canvas, ({ width, height }) => {
		scene.resize(width, height);
		draw();
	});
	const redraw = () => {
		if (size.current()) draw();
	};
	const timer = createTimer({
		frameRate,
		autoplay: false,
		onUpdate: (self) => {
			seconds = startSeconds + self.currentTime / MS_PER_SECOND;
			redraw();
		},
	});
	for (const type of CONTEXT_RESTORED_EVENTS) {
		canvas.addEventListener(type, redraw);
	}

	return {
		play() {
			scene.play?.();
			timer.play();
		},
		pause() {
			scene.pause?.();
			timer.pause();
		},
		still() {
			timer.pause();
			if (scene.still) scene.still();
			else scene.pause?.();
			seconds = stillSeconds;
			redraw();
		},
		dispose() {
			timer.cancel();
			size.dispose();
			for (const type of CONTEXT_RESTORED_EVENTS) {
				canvas.removeEventListener(type, redraw);
			}
			scene.dispose?.();
		},
	};
}

export function playScene(
	root: HTMLElement,
	createScene: (canvas: HTMLCanvasElement) => CellScene | null,
	options: ScenePlayerOptions
) {
	const canvas = scenePart(root, SCENE_FIELD_PART);
	const scene = canvas ? createScene(canvas) : null;
	return canvas && scene ? createScenePlayer(canvas, scene, options) : null;
}

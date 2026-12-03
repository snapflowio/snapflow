/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimer } from 'animejs';
import { observeCanvasSize } from '@/components/landing/visuals/webgl/fullscreen-program';

const MS_PER_SECOND = 1000;

export type CellScene = {
	resize(columns: number, rows: number): void;
	render(seconds: number): void;
};

export type ScenePlayerOptions = {
	part: string;
	frameRate: number;
	stillSeconds: number;
};

export function createScenePlayer(
	root: HTMLElement,
	createScene: (canvas: HTMLCanvasElement) => CellScene | null,
	options: ScenePlayerOptions
) {
	const canvas = root.querySelector<HTMLCanvasElement>(
		`[data-part="${options.part}"]`
	);
	if (!canvas) return null;
	const scene = createScene(canvas);
	if (!scene) return null;
	let seconds = options.stillSeconds;
	observeCanvasSize(canvas, ({ width, height }) => {
		scene.resize(width, height);
		scene.render(seconds);
	});
	const timer = createTimer({
		frameRate: options.frameRate,
		autoplay: false,
		onUpdate: (self) => {
			seconds = options.stillSeconds + self.currentTime / MS_PER_SECOND;
			scene.render(seconds);
		},
	});

	return {
		play() {
			timer.play();
		},
		pause() {
			timer.pause();
		},
		still() {
			timer.pause();
			seconds = options.stillSeconds;
			scene.render(seconds);
		},
	};
}

export type ScenePlayer = NonNullable<ReturnType<typeof createScenePlayer>>;

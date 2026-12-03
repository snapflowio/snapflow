/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimer } from 'animejs';
import { createLightField } from '@/components/landing/features/light-field';
import {
	MAP_FRAME_RATE,
	MAP_PART,
	MAP_TONES,
	STILL_SECONDS,
} from './capacity-config';
import { type CapacityScene, createCapacityScene } from './capacity-scene';

const MS_PER_SECOND = 1000;

export function createCapacityPlayer(root: HTMLElement) {
	const canvas = root.querySelector<HTMLCanvasElement>(
		`[data-part="${MAP_PART.field}"]`
	);
	if (!canvas) return null;
	let seconds = STILL_SECONDS;
	let scene: CapacityScene | null = null;
	const field = createLightField(
		canvas,
		root,
		() => {
			scene?.resize();
			scene?.render(seconds);
		},
		{ unitWidth: () => root.clientWidth, structureTones: MAP_TONES }
	);
	const ready = createCapacityScene(field);
	scene = ready;
	ready.resize();
	ready.render(seconds);
	const timer = createTimer({
		frameRate: MAP_FRAME_RATE,
		autoplay: false,
		onUpdate: (self) => {
			seconds = STILL_SECONDS + self.currentTime / MS_PER_SECOND;
			ready.render(seconds);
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
			seconds = STILL_SECONDS;
			ready.render(seconds);
		},
	};
}

export type CapacityPlayer = NonNullable<
	ReturnType<typeof createCapacityPlayer>
>;

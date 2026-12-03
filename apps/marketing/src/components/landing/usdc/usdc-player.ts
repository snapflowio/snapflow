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
import { createCoinStream } from './coin-stream-scene';
import { STILL_SECONDS, STREAM_FRAME_RATE, STREAM_PART } from './usdc-config';

const MS_PER_SECOND = 1000;

export function createUsdcPlayer(root: HTMLElement) {
	const canvas = root.querySelector<HTMLCanvasElement>(
		`[data-part="${STREAM_PART.field}"]`
	);
	if (!canvas) return null;
	const stream = createCoinStream(canvas);
	if (!stream) return null;
	let seconds = STILL_SECONDS;
	observeCanvasSize(canvas, ({ width, height }) => {
		stream.resize(width, height);
		stream.render(seconds);
	});
	const timer = createTimer({
		frameRate: STREAM_FRAME_RATE,
		autoplay: false,
		onUpdate: (self) => {
			seconds = STILL_SECONDS + self.currentTime / MS_PER_SECOND;
			stream.render(seconds);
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
			stream.render(seconds);
		},
	};
}

export type UsdcPlayer = NonNullable<ReturnType<typeof createUsdcPlayer>>;

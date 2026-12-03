/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createScenePlayer } from '@/components/landing/visuals/webgl/scene-player';
import { createCoinStream } from './coin-stream-scene';
import { STILL_SECONDS, STREAM_FRAME_RATE, STREAM_PART } from './usdc-config';

export function createUsdcPlayer(root: HTMLElement) {
	return createScenePlayer(root, createCoinStream, {
		part: STREAM_PART.field,
		frameRate: STREAM_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}

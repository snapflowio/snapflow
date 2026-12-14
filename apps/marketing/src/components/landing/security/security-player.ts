/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { playScenePart } from '@/components/landing/visuals/webgl/scene-player';
import { createHostScene } from './host-scene';
import { HOST_FRAME_RATE, HOST_PART, STILL_SECONDS } from './security-config';

export function createSecurityPlayer(root: HTMLElement) {
	return playScenePart(root, HOST_PART.field, createHostScene, {
		frameRate: HOST_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createLightField } from '@/components/landing/features/light-field';
import { SCENE_FIELD_PART } from '@/components/landing/visuals/scenes';
import {
	createScenePlayer,
	scenePart,
} from '@/components/landing/visuals/webgl/scene-player';
import { MAP_FRAME_RATE, MAP_TONES, STILL_SECONDS } from './capacity-config';
import { createCapacityScene } from './capacity-scene';

export function createCapacityPlayer(root: HTMLElement) {
	const canvas = scenePart(root, SCENE_FIELD_PART);
	if (!canvas) return null;
	const field = createLightField(canvas, root, {
		unitWidth: () => root.clientWidth,
		structureTones: MAP_TONES,
	});
	const scene = createCapacityScene(field);
	return createScenePlayer(
		canvas,
		{
			resize: (columns, rows) => {
				field.resize(columns, rows);
				scene.resize();
			},
			render: scene.render,
		},
		{ frameRate: MAP_FRAME_RATE, stillSeconds: STILL_SECONDS }
	);
}

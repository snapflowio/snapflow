/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createScenePlayer,
	scenePart,
} from '@/components/landing/visuals/webgl/scene-player';
import { createHostsScene } from './hosts-scene';
import { createLightField, type LightField } from './light-field';
import { createMarketplaceScene } from './marketplace-scene';
import { createSandboxesScene } from './sandboxes-scene';
import { createSdkScene } from './sdk-scene';
import {
	MS_PER_SECOND,
	type SceneRun,
	STAGE,
	STAGE_PART,
	StageScene,
} from './stage-config';

const START_SECONDS = 0;

const SCENES = {
	[StageScene.Marketplace]: createMarketplaceScene,
	[StageScene.Sandboxes]: createSandboxesScene,
	[StageScene.Hosts]: createHostsScene,
	[StageScene.Sdk]: createSdkScene,
} as const satisfies Record<
	StageScene,
	(field: LightField, root: HTMLElement) => SceneRun
>;

export function createStagePlayer(root: HTMLElement, scene: StageScene) {
	const canvas = scenePart(root, STAGE_PART.field);
	if (!canvas) return null;
	const field = createLightField(canvas, root);
	const run = SCENES[scene](field, root);
	return createScenePlayer(
		canvas,
		{
			resize: field.resize,
			render: run.render,
			play: () => {
				run.timeline.play();
			},
			pause: () => {
				run.timeline.pause();
			},
			still: () => {
				run.timeline.pause();
				run.timeline.seek(run.stillMs);
			},
		},
		{
			frameRate: STAGE.frameRate,
			startSeconds: START_SECONDS,
			stillSeconds: run.stillMs / MS_PER_SECOND,
		}
	);
}

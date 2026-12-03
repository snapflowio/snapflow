/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createTimer } from 'animejs';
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
	const canvas = root.querySelector<HTMLCanvasElement>(
		`[data-part="${STAGE_PART.field}"]`
	);
	if (!canvas) return null;
	let seconds = 0;
	let redraw: (() => void) | null = null;
	const field = createLightField(canvas, root, () => redraw?.());
	const run = SCENES[scene](field, root);
	const timer = createTimer({
		frameRate: STAGE.frameRate,
		autoplay: false,
		onUpdate: (self) => {
			seconds = self.currentTime / MS_PER_SECOND;
			run.render(seconds);
		},
	});
	redraw = () => run.render(seconds);

	return {
		play() {
			run.timeline.play();
			timer.play();
		},
		pause() {
			run.timeline.pause();
			timer.pause();
		},
		still() {
			run.timeline.pause();
			timer.pause();
			run.timeline.seek(run.stillMs);
			seconds = run.stillMs / MS_PER_SECOND;
			run.render(seconds);
		},
	};
}

export type StagePlayer = NonNullable<ReturnType<typeof createStagePlayer>>;

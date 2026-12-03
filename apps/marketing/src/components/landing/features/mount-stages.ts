/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { StageScene } from './stage-config';
import {
	createStageClock,
	observeStageScale,
	type SceneContext,
	stagePart,
} from './stage-runtime';

const STAGE_SELECTOR = '[data-workload-stage]';
const PAUSED_CLASS = 'paused';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const SCENES = {
	[StageScene.Ring]: () =>
		import('./ring-scene').then((module) => module.mountRingScene),
	[StageScene.Grid]: () =>
		import('./grid-scene').then((module) => module.mountGridScene),
	[StageScene.Flow]: () =>
		import('./flow-scene').then((module) => module.mountFlowScene),
	[StageScene.Code]: () =>
		import('./code-scene').then((module) => module.mountCodeScene),
} as const;

function isScene(value: string | undefined): value is StageScene {
	return Object.values<string | undefined>(StageScene).includes(value);
}

function controlStage(root: HTMLElement, reducedMotion: MediaQueryList) {
	const scene = root.dataset.workloadStage;
	if (!isScene(scene)) return;
	const inner = stagePart(root, 'stage-inner');
	observeStageScale(root, inner);
	let visible = false;
	let mounted: { clock: SceneContext['clock']; abort: AbortController } | null =
		null;
	let loading = false;

	async function mount() {
		if (!isScene(scene)) return;
		loading = true;
		const abort = new AbortController();
		const clock = createStageClock();
		const context: SceneContext = {
			root,
			inner,
			clock,
			signal: abort.signal,
			reduced: reducedMotion.matches,
		};
		const create = await SCENES[scene]();
		loading = false;
		mounted = { clock, abort };
		clock.setActive(visible && !document.hidden);
		void create(context).start();
	}

	function destroy() {
		mounted?.abort.abort();
		mounted?.clock.destroy();
		mounted = null;
	}

	function update() {
		const active = visible && !document.hidden;
		root.classList.toggle(PAUSED_CLASS, !active);
		if (!active) {
			mounted?.clock.setActive(false);
			return;
		}
		if (!mounted && !loading) {
			void mount();
			return;
		}
		mounted?.clock.setActive(true);
	}

	new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		update();
	}).observe(root);
	document.addEventListener('visibilitychange', update);
	reducedMotion.addEventListener('change', () => {
		destroy();
		update();
	});
}

export function mountWorkloadStages() {
	const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
	for (const root of document.querySelectorAll<HTMLElement>(STAGE_SELECTOR)) {
		controlStage(root, reducedMotion);
	}
}

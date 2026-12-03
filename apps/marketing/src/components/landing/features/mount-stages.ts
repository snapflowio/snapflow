/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { mountLazyScenes } from '@/components/landing/visuals/webgl/mount-lazy-scene';
import { STAGE, STAGE_PART, StageScene } from './stage-config';

const STAGE_SELECTOR = '[data-workload-stage]';
const PRELOAD_MARGIN = '300px 0px';
const SCALE_PROPERTY = '--stage-scale';

function isScene(value: string | undefined): value is StageScene {
	return Object.values<string | undefined>(StageScene).includes(value);
}

function observeScale(root: HTMLElement) {
	const inner = root.querySelector<HTMLElement>(
		`[data-part="${STAGE_PART.inner}"]`
	);
	if (!inner) return;
	new ResizeObserver(() => {
		const scale = root.clientWidth / STAGE.width;
		inner.style.transform = `scale(${scale})`;
		root.style.setProperty(SCALE_PROPERTY, String(scale));
	}).observe(root);
}

export function mountWorkloadStages() {
	for (const root of document.querySelectorAll<HTMLElement>(STAGE_SELECTOR)) {
		observeScale(root);
	}
	mountLazyScenes(
		STAGE_SELECTOR,
		async (root) => {
			const scene = root.dataset.workloadStage;
			if (!isScene(scene)) return null;
			const { createStagePlayer } = await import('./stage-player');
			return createStagePlayer(root, scene);
		},
		{ preloadMargin: PRELOAD_MARGIN }
	);
}

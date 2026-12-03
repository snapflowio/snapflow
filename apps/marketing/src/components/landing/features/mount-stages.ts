/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { STAGE, STAGE_PART, StageScene } from './stage-config';
import type { StagePlayer } from './stage-player';

const STAGE_SELECTOR = '[data-workload-stage]';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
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

function controlStage(root: HTMLElement, reducedMotion: MediaQueryList) {
	const scene = root.dataset.workloadStage;
	if (!isScene(scene)) return;
	observeScale(root);
	let near = false;
	let visible = false;
	let loading = false;
	let player: StagePlayer | null = null;

	async function load(stageScene: StageScene) {
		loading = true;
		const { createStagePlayer } = await import('./stage-player');
		player = createStagePlayer(root, stageScene);
		update();
	}

	function update() {
		if (!player) {
			if (near && !loading && isScene(scene)) void load(scene);
			return;
		}
		if (reducedMotion.matches) player.still();
		else if (visible && !document.hidden) player.play();
		else player.pause();
	}

	new IntersectionObserver(
		([entry]) => {
			near = entry.isIntersecting;
			update();
		},
		{ rootMargin: PRELOAD_MARGIN }
	).observe(root);
	new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		update();
	}).observe(root);
	document.addEventListener('visibilitychange', update);
	reducedMotion.addEventListener('change', update);
}

export function mountWorkloadStages() {
	const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
	for (const root of document.querySelectorAll<HTMLElement>(STAGE_SELECTOR)) {
		controlStage(root, reducedMotion);
	}
}

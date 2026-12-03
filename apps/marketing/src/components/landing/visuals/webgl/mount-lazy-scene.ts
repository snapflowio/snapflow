/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ScenePlayer } from '@/components/landing/visuals/webgl/scene-player';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const PRELOAD_MARGIN = '400px 0px';

type LoadPlayer = (root: HTMLElement) => Promise<ScenePlayer | null>;

function controlScene(
	root: HTMLElement,
	loadPlayer: LoadPlayer,
	reducedMotion: MediaQueryList
) {
	let near = false;
	let visible = false;
	let loading = false;
	let player: ScenePlayer | null = null;

	async function load() {
		loading = true;
		player = await loadPlayer(root);
		update();
	}

	function update() {
		if (!player) {
			if (near && !loading) void load();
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

export function mountLazyScenes(selector: string, loadPlayer: LoadPlayer) {
	const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);
	for (const root of document.querySelectorAll<HTMLElement>(selector)) {
		controlScene(root, loadPlayer, reducedMotion);
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { motionStopped, onMotionChange } from '@/lib/motion-preference';

const PRELOAD_MARGIN = '400px 0px';
const AREA_STEPS = 20;
const AREA_THRESHOLDS = Array.from(
	{ length: AREA_STEPS + 1 },
	(_, step) => step / AREA_STEPS
);

export type LazyPlayer = {
	play(): void;
	pause(): void;
	still(): void;
};

export type LoadPlayer = (root: HTMLElement) => Promise<LazyPlayer | null>;

type LazySceneOptions = {
	preloadMargin?: string;
};

type SceneControl = {
	area: number;
	update: () => void;
};

const controls = new Set<SceneControl>();
let focused: SceneControl | null = null;

function refocus() {
	let next: SceneControl | null = null;
	for (const control of controls) {
		if (control.area > 0 && (!next || control.area > next.area)) {
			next = control;
		}
	}
	if (next === focused) return;
	focused = next;
	for (const control of controls) control.update();
}

function controlScene(
	root: HTMLElement,
	loadPlayer: LoadPlayer,
	preloadMargin: string
) {
	let near = false;
	let loading = false;
	let player: LazyPlayer | null = null;
	const control: SceneControl = { area: 0, update };
	controls.add(control);

	async function load() {
		loading = true;
		try {
			player = await loadPlayer(root);
		} catch (error) {
			reportError(error);
			return;
		}
		update();
	}

	function update() {
		if (!player) {
			if (near && !loading) void load();
			return;
		}
		if (motionStopped()) player.still();
		else if (focused === control && !document.hidden) player.play();
		else player.pause();
	}

	new IntersectionObserver(
		([entry]) => {
			near = entry.isIntersecting;
			update();
		},
		{ rootMargin: preloadMargin }
	).observe(root);
	new IntersectionObserver(
		([entry]) => {
			const { width, height } = entry.intersectionRect;
			control.area = entry.isIntersecting ? width * height : 0;
			refocus();
			update();
		},
		{ threshold: AREA_THRESHOLDS }
	).observe(root);
	document.addEventListener('visibilitychange', update);
	onMotionChange(update);
}

export function mountLazyScenes(
	selector: string,
	loadPlayer: LoadPlayer,
	options: LazySceneOptions = {}
) {
	const preloadMargin = options.preloadMargin ?? PRELOAD_MARGIN;
	for (const root of document.querySelectorAll<HTMLElement>(selector)) {
		controlScene(root, loadPlayer, preloadMargin);
	}
}

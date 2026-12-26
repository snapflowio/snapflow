/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SceneName } from './scenes';
import { type LoadPlayer, mountLazyScenes } from './webgl/mount-lazy-scene';

const SCENE_SELECTOR = '[data-scene]';

const SCENE_PLAYERS: Readonly<Record<SceneName, LoadPlayer>> = {
	[SceneName.CAPACITY_MAP]: async (root) => {
		const { createCapacityPlayer } = await import(
			'@/components/landing/capacity/capacity-player'
		);
		return createCapacityPlayer(root);
	},
	[SceneName.MACHINE_FIELD]: async (root) => {
		const { createHostsPlayer } = await import(
			'@/components/landing/hosts/machine-field-scene'
		);
		return createHostsPlayer(root);
	},
	[SceneName.HOST_SCENE]: async (root) => {
		const { createSecurityPlayer } = await import(
			'@/components/landing/security/host-scene'
		);
		return createSecurityPlayer(root);
	},
	[SceneName.USDC_STREAM]: async (root) => {
		const { createUsdcPlayer } = await import(
			'@/components/landing/usdc/coin-stream-scene'
		);
		return createUsdcPlayer(root);
	},
};

function isSceneName(value: string | undefined): value is SceneName {
	return value !== undefined && Object.hasOwn(SCENE_PLAYERS, value);
}

export function mountScenes() {
	mountLazyScenes(SCENE_SELECTOR, async (root) => {
		const { scene } = root.dataset;
		return isSceneName(scene) ? SCENE_PLAYERS[scene](root) : null;
	});
}

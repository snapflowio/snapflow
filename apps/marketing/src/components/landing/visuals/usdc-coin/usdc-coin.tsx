/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { lazy } from 'react';
import { LazyWebglScene } from '../webgl/lazy-webgl-scene';

const UsdcCoinScene = lazy(() =>
	import('./usdc-coin-scene').then((module) => ({
		default: module.UsdcCoinScene,
	}))
);

export function UsdcCoin() {
	return (
		<LazyWebglScene
			scene={UsdcCoinScene}
			className="pointer-events-none absolute inset-0 overflow-hidden"
		/>
	);
}

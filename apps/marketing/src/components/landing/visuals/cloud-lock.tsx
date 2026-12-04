/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { lazy } from 'react';
import { LazyWebglScene } from './webgl/lazy-webgl-scene';

const PadlockScene = lazy(() =>
	import('./padlock/padlock-scene').then((module) => ({
		default: module.PadlockScene,
	}))
);

export function CloudLock() {
	return <LazyWebglScene scene={PadlockScene} className="relative size-full" />;
}

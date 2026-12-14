/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { mountLazyScenes } from '@/components/landing/visuals/webgl/mount-lazy-scene';

const HOST_SELECTOR = '[data-host-scene]';

export function mountHostScene() {
	mountLazyScenes(HOST_SELECTOR, async (root) => {
		const { createSecurityPlayer } = await import('./security-player');
		return createSecurityPlayer(root);
	});
}

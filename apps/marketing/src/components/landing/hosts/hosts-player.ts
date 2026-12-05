/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { playScenePart } from '@/components/landing/visuals/webgl/scene-player';
import { FIELD_FRAME_RATE, FIELD_PART, STILL_SECONDS } from './hosts-config';
import { createMachineField } from './machine-field-scene';

export function createHostsPlayer(root: HTMLElement) {
	return playScenePart(root, FIELD_PART.field, createMachineField, {
		frameRate: FIELD_FRAME_RATE,
		stillSeconds: STILL_SECONDS,
	});
}

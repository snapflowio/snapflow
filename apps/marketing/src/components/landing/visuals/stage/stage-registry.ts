/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { lazy } from 'react';

export const STAGE_VIEW_ATTRIBUTE = 'data-stage-view';

export const STAGE_SCENES = {
	'quiet-dither': lazy(() =>
		import('../quiet-dither/quiet-dither').then((module) => ({
			default: module.QuietDither,
		}))
	),
	river: lazy(() =>
		import('../river/river-view').then((module) => ({
			default: module.RiverView,
		}))
	),
};

export type StageSceneId = keyof typeof STAGE_SCENES;

function isStageScene(value: string | null): value is StageSceneId {
	return value !== null && Object.hasOwn(STAGE_SCENES, value);
}

export function findStageTracks() {
	return Array.from(
		document.querySelectorAll<HTMLElement>(`[${STAGE_VIEW_ATTRIBUTE}]`)
	).flatMap((element, order) => {
		const scene = element.getAttribute(STAGE_VIEW_ATTRIBUTE);
		return isStageScene(scene) ? [{ element, scene, order }] : [];
	});
}

export type StageTrack = ReturnType<typeof findStageTracks>[number];

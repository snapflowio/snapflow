/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Timeline } from 'animejs';

export const StageScene = {
	Marketplace: 'marketplace',
	Sandboxes: 'sandboxes',
	Hosts: 'hosts',
	Sdk: 'sdk',
} as const;

export type StageScene = (typeof StageScene)[keyof typeof StageScene];

export const STAGE = {
	width: 646,
	height: 499,
	frameRate: 30,
} as const;

export const STAGE_PART = {
	inner: 'stage-inner',
	field: 'field',
	code: 'code',
	codeBlock: 'code-block',
} as const;

export const MS_PER_SECOND = 1000;

export type SceneRun = {
	timeline: Timeline;
	render: (seconds: number) => void;
	stillMs: number;
};

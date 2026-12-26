/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { StageScene } from './stage-config';

export const SDK_CODE = [
	[
		'const sandbox = await',
		'  snapflow.sandboxes.create({',
		'    image: "node:22",',
		'    resources: {',
		'      cpu: 8, memory: 16,',
		'    },',
		'  })',
	],
	['await sandbox.process', '  .exec("npm test")'],
	['await sandbox', '  .preview(3000).share()'],
] as const;

export const PANEL_SCENES = [
	StageScene.Sandboxes,
	StageScene.Sdk,
	StageScene.Marketplace,
	StageScene.Hosts,
] as const;

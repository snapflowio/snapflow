/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';

export const NO_PERMISSION = 'none';

export const PERMISSION_READ_REFUSED: ReadonlySet<number> = new Set([
	HttpStatus.FORBIDDEN,
	HttpStatus.NOT_FOUND,
]);

export const GITLAB_PULL_REQUEST = {
	OPEN_STATE: 'opened',
	WRITE_ACCESS_LEVEL: 30,
	ACCESS_LEVELS: new Map<number, string>([
		[0, NO_PERMISSION],
		[5, 'minimal access'],
		[10, 'guest'],
		[15, 'planner'],
		[20, 'reporter'],
		[30, 'developer'],
		[40, 'maintainer'],
		[50, 'owner'],
	]),
} as const;

export const GITEA_PULL_REQUEST = {
	OPEN_STATE: 'open',
	AGIT_REF_PREFIX: 'refs/pull/',
	WRITE_PERMISSIONS: new Set([
		'write',
		'admin',
		'owner',
	]) as ReadonlySet<string>,
} as const;

export const BITBUCKET_PULL_REQUEST = {
	OPEN_STATE: 'OPEN',
	ID_SEPARATOR: '#',
	WRITE_PERMISSIONS: new Set(['write', 'admin']) as ReadonlySet<string>,
} as const;

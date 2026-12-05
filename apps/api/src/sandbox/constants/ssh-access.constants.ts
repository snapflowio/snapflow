/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ApiHeaderOptions } from '@nestjs/swagger';
import { SSH_ACCESS_LIFETIME_LIMITS } from '@snapflow/schemas/sandbox/constants/ssh-access.constants';

export const SSH_ACCESS = {
	...SSH_ACCESS_LIFETIME_LIMITS,
	defaultLifetimeMinutes: 60,
	standardPort: 22,
} as const;

export const SSH_ACCESS_TOKEN_HEADER = {
	name: 'X-Snapflow-SSH-Access-Token',
	description:
		'SSH access token to revoke. If not provided, all SSH access for the sandbox will be revoked.',
	required: false,
	schema: {
		type: 'string',
	},
} as const satisfies ApiHeaderOptions;

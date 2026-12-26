/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type * as z from 'zod';

const REDACTED_ENV_NOTE =
	'null when the caller lacks the env_vars:read permission';

export function redactableEnv(env: z.ZodString): z.ZodNullable<z.ZodString> {
	return env
		.nullable()
		.meta({ description: `${env.description}; ${REDACTED_ENV_NOTE}` });
}

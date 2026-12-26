/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ENV_NAME_PATTERN } from '@snapflow/schemas/service/fields/env-file.field';
import { parseEnvFile } from '@snapflow/schemas/service/utils/env-file.util';

export function parseEnvKeys(env: string | null | undefined): string[] {
	return [...parseEnvFile(env ?? '').keys()].filter((key) =>
		ENV_NAME_PATTERN.test(key)
	);
}

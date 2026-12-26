/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomInt } from 'node:crypto';
import {
	DATABASE_PASSWORD_ALPHABET,
	DATABASE_PASSWORD_LIMITS,
} from '@snapflow/schemas/database/constants/database-engine.constants';

export function newDatabasePassword(): string {
	return Array.from(
		{ length: DATABASE_PASSWORD_LIMITS.GENERATED_LENGTH },
		() =>
			DATABASE_PASSWORD_ALPHABET[randomInt(DATABASE_PASSWORD_ALPHABET.length)]
	).join('');
}

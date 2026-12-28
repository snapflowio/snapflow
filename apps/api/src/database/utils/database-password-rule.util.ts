/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DATABASE_ENGINE_PROFILES,
	type DatabaseEngineProfile,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';

export function unsupportedPasswordCharacters(
	engine: DatabaseEngine,
	password: string
): string[] {
	const { passwordExcludedCharacters }: DatabaseEngineProfile =
		DATABASE_ENGINE_PROFILES[engine];
	return [...passwordExcludedCharacters].filter((character) =>
		password.includes(character)
	);
}

export function unsupportedPasswordMessage(
	engine: DatabaseEngine,
	characters: readonly string[]
): string {
	return `The ${engine} image cannot set up a password that contains ${characters.join(' ')}`;
}

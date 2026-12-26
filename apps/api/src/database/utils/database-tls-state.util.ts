/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { parseCommandWords } from '@snapflow/schemas/common/utils/command-words.util';
import type { Service } from '../../service/entities/service.entity';
import { DATABASE_ENGINES } from '../engines/database-engines';
import type { Database } from '../entities/database.entity';

export function tlsSupported({ engine }: Pick<Database, 'engine'>): boolean {
	return DATABASE_ENGINES[engine].tls !== null;
}

export function tlsActive(database: Database): boolean {
	return database.tlsEnabled && tlsSupported(database);
}

export function tlsServed({
	service,
	database,
}: {
	service: Pick<Service, 'command'>;
	database: Database;
}): boolean {
	const { tls } = DATABASE_ENGINES[database.engine];
	if (!tls || !tlsActive(database)) return false;
	if (!tls.launchers) return true;
	const command = service.command?.trim();
	const [program] = (command && parseCommandWords(command)) || [];
	return !program || tls.launchers.includes(posix.basename(program));
}

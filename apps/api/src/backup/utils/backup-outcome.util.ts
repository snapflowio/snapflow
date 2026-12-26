/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import { planMissingAlert } from './recurring-backup.util';

export async function recordBackupSuccess(
	manager: EntityManager,
	backup: RecurringBackup
): Promise<void> {
	const now = await databaseNow(manager);
	backup.lastSucceededAt = now;
	backup.pruneAt = now;
	planMissingAlert(backup, now);
	await manager.flush();
}

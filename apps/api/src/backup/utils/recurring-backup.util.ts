/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { nextCronRun } from '@snapflow/schemas/common/utils/cron.util';
import { withoutUndefined } from '../../common/utils/defined-fields.util';
import { addDays } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import type { RecurringBackupInput } from '../types/recurring-backup.types';

export function planMissingAlert(backup: RecurringBackup, from: Date): void {
	backup.missingAlertAt =
		backup.enabled && backup.missingAlertDays
			? addDays(from, backup.missingAlertDays)
			: null;
}

export async function planRecurringBackup(
	manager: EntityManager,
	backup: RecurringBackup
): Promise<void> {
	const now = await databaseNow(manager);
	planRun(backup, now);
	planMissingAlert(backup, now);
}

export async function updateRecurringBackup(
	manager: EntityManager,
	backup: RecurringBackup,
	input: RecurringBackupInput
): Promise<void> {
	const {
		cronExpression,
		timezone,
		enabled,
		missingAlertDays,
		keepLatestCount,
		maximumAgeDays,
		maximumTotalSizeGiB,
	} = backup;
	Object.assign(backup, withoutUndefined(input));
	const now = await databaseNow(manager);
	const toggled = backup.enabled !== enabled;
	if (
		toggled ||
		backup.cronExpression !== cronExpression ||
		backup.timezone !== timezone
	) {
		planRun(backup, now);
	}
	if (toggled || backup.missingAlertDays !== missingAlertDays) {
		planMissingAlert(backup, now);
	}
	if (
		backup.keepLatestCount !== keepLatestCount ||
		backup.maximumAgeDays !== maximumAgeDays ||
		backup.maximumTotalSizeGiB !== maximumTotalSizeGiB
	) {
		backup.pruneAt = now;
	}
}

function planRun(backup: RecurringBackup, now: Date): void {
	backup.nextRunAt = backup.enabled
		? nextCronRun(backup.cronExpression, backup.timezone, now)
		: null;
}

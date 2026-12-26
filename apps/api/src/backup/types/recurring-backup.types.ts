/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import type { ServiceSummary } from '../../service/queries/service-summary.query';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import type { LatestRun } from '../queries/latest-run.query';

export type RecurringBackupInput = Partial<
	Pick<
		RecurringBackup,
		| 'destinationId'
		| 'cronExpression'
		| 'timezone'
		| 'enabled'
		| 'prefix'
		| 'keepLatestCount'
		| 'maximumAgeDays'
		| 'maximumTotalSizeGiB'
		| 'missingAlertDays'
	>
>;

export interface BackupMaintenanceTarget<
	Backup extends RecurringBackup = RecurringBackup,
> {
	readonly entity: EntityClass<Backup>;
	readonly dashboardTab: string;
	label(backup: Backup): string;
}

export interface BackupListDetails {
	service: ServiceSummary;
	destinationName: string;
	lastRun: LatestRun | null;
}

export interface BackupListEntry<Backup extends RecurringBackup> {
	backup: Backup;
	details: BackupListDetails;
}

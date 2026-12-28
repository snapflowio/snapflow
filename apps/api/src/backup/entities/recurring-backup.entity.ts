/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Entity,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { DEFAULT_BACKUP_PREFIX } from '@snapflow/schemas/backup/constants/backup.constants';
import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import type { CronOwner } from '../../infra/cron-dispatch/types/cron-dispatch.types';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';

export type RecurringBackupDefaults =
	| 'createdAt'
	| 'updatedAt'
	| 'timezone'
	| 'enabled'
	| 'nextRunAt'
	| 'prefix'
	| 'keepLatestCount'
	| 'maximumAgeDays'
	| 'maximumTotalSizeGiB'
	| 'missingAlertDays'
	| 'missingAlertAt'
	| 'lastSucceededAt'
	| 'pruneAt';

@Entity({ abstract: true })
export abstract class RecurringBackup implements CronOwner {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	abstract organizationId: string;

	abstract serviceId: string;

	abstract destinationId: string;

	@Unique()
	@Property(varcharColumn('appName'))
	appName: string;

	@Property(textColumn('cronExpression'))
	cronExpression: string;

	@Property({ ...textColumn('timezone'), default: DEFAULT_TIME_ZONE })
	timezone: string = DEFAULT_TIME_ZONE;

	@Property({ ...booleanColumn('enabled'), default: true })
	enabled = true;

	@Property(nullableColumn(timestampColumn('nextRunAt')))
	nextRunAt: Date | null = null;

	@Property({ ...textColumn('prefix'), default: DEFAULT_BACKUP_PREFIX })
	prefix: string = DEFAULT_BACKUP_PREFIX;

	@Property(nullableColumn(integerColumn('keepLatestCount')))
	keepLatestCount: number | null = null;

	@Property(nullableColumn(integerColumn('maximumAgeDays')))
	maximumAgeDays: number | null = null;

	@Property(nullableColumn(integerColumn('maximumTotalSizeGiB')))
	maximumTotalSizeGiB: number | null = null;

	@Property(nullableColumn(integerColumn('missingAlertDays')))
	missingAlertDays: number | null = null;

	@Property(nullableColumn(timestampColumn('missingAlertAt')))
	missingAlertAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('lastSucceededAt')))
	lastSucceededAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('pruneAt')))
	pruneAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import { DEFAULT_SCHEDULE_TIMEOUT_SECONDS } from '@snapflow/schemas/schedule/constants/schedule.constants';
import {
	DEFAULT_SCHEDULE_SHELL,
	ScheduleShell,
} from '@snapflow/schemas/schedule/enums/schedule-shell.enum';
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
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'schedule' })
@Index({
	name: 'IDX_schedule_service_created',
	properties: ['serviceId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_schedule_due',
	properties: ['nextRunAt'],
	where: '"enabled"',
})
@Check({
	name: 'CHK_schedule_shell',
	expression: `"shell" in (${sqlValueList(ScheduleShell)})`,
})
@Check({
	name: 'CHK_schedule_failures',
	expression:
		'"consecutiveFailures" >= 0 and ("consecutiveFailures" > 0) = ("failingSince" is not null)',
})
export class Schedule implements CronOwner {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'description'
		| 'serviceName'
		| 'shell'
		| 'timezone'
		| 'timeoutSeconds'
		| 'enabled'
		| 'nextRunAt'
		| 'consecutiveFailures'
		| 'failingSince'
		| 'lastFailureNotifiedAt'
		| 'disabledReason';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_schedule_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_schedule_service',
	})
	serviceId: string;

	@Property(textColumn('name'))
	name: string;

	@Property({ ...textColumn('description'), default: '' })
	description = '';

	@Property(textColumn('cronExpression'))
	cronExpression: string;

	@Property({ ...textColumn('timezone'), default: DEFAULT_TIME_ZONE })
	timezone: string = DEFAULT_TIME_ZONE;

	@Property({ ...varcharColumn('shell'), default: DEFAULT_SCHEDULE_SHELL })
	shell: ScheduleShell = DEFAULT_SCHEDULE_SHELL;

	@Property(textColumn('command'))
	command: string;

	@Property(nullableColumn(textColumn('serviceName')))
	serviceName: string | null = null;

	@Property({
		...integerColumn('timeoutSeconds'),
		default: DEFAULT_SCHEDULE_TIMEOUT_SECONDS,
	})
	timeoutSeconds: number = DEFAULT_SCHEDULE_TIMEOUT_SECONDS;

	@Property({ ...booleanColumn('enabled'), default: true })
	enabled = true;

	@Property(nullableColumn(timestampColumn('nextRunAt')))
	nextRunAt: Date | null = null;

	@Property({ ...integerColumn('consecutiveFailures'), default: 0 })
	consecutiveFailures = 0;

	@Property(nullableColumn(timestampColumn('failingSince')))
	failingSince: Date | null = null;

	@Property(nullableColumn(timestampColumn('lastFailureNotifiedAt')))
	lastFailureNotifiedAt: Date | null = null;

	@Property(nullableColumn(textColumn('disabledReason')))
	disabledReason: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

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
	Property,
} from '@mikro-orm/decorators/legacy';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import {
	RecurringBackup,
	type RecurringBackupDefaults,
} from '../../backup/entities/recurring-backup.entity';
import { Destination } from '../../destination/entities/destination.entity';
import {
	nullableColumn,
	textColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'service_backup' })
@Index({
	name: 'IDX_service_backup_service_created',
	properties: ['serviceId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_service_backup_due',
	properties: ['nextRunAt'],
	where: '"enabled"',
})
@Check({
	name: 'CHK_service_backup_engine',
	expression: `"engine" is null or "engine" in (${sqlValueList(DatabaseEngine)})`,
})
@Check({
	name: 'CHK_service_backup_compose_service',
	expression:
		'("serviceName" is null) = ("engine" is null) and ("serviceName" is not null or ("databaseUser" is null and "encryptedDatabasePassword" is null))',
})
export class ServiceBackup extends RecurringBackup {
	[OptionalProps]?:
		| RecurringBackupDefaults
		| 'customName'
		| 'serviceName'
		| 'engine'
		| 'databaseUser'
		| 'encryptedDatabasePassword';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_backup_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_backup_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => Destination,
		mapToPk: true,
		joinColumn: 'destinationId',
		columnType: 'uuid',
		deleteRule: 'no action',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_backup_destination',
	})
	destinationId: string;

	@Property(textColumn('databaseName'))
	databaseName: string;

	@Property({ ...textColumn('customName'), default: '' })
	customName = '';

	@Property(nullableColumn(textColumn('serviceName')))
	serviceName: string | null = null;

	@Property(nullableColumn(varcharColumn('engine')))
	engine: DatabaseEngine | null = null;

	@Property(nullableColumn(textColumn('databaseUser')))
	databaseUser: string | null = null;

	@Property(nullableColumn(textColumn('encryptedDatabasePassword')))
	encryptedDatabasePassword: string | null = null;
}

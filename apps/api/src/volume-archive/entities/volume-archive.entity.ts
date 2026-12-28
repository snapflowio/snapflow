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
	Entity,
	Index,
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	RecurringBackup,
	type RecurringBackupDefaults,
} from '../../backup/entities/recurring-backup.entity';
import { Destination } from '../../destination/entities/destination.entity';
import {
	booleanColumn,
	textColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'volume_archive' })
@Index({
	name: 'IDX_volume_archive_service_created',
	properties: ['serviceId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_volume_archive_due',
	properties: ['nextRunAt'],
	where: '"enabled"',
})
export class VolumeArchive extends RecurringBackup {
	[OptionalProps]?: RecurringBackupDefaults | 'turnOff';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_archive_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_archive_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => Destination,
		mapToPk: true,
		joinColumn: 'destinationId',
		columnType: 'uuid',
		deleteRule: 'no action',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_archive_destination',
	})
	destinationId: string;

	@Property(textColumn('name'))
	name: string;

	@Property(textColumn('volumeName'))
	volumeName: string;

	@Property({ ...booleanColumn('turnOff'), default: false })
	turnOff = false;
}

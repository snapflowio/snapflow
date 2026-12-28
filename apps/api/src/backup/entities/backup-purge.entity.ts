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
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { Destination } from '../../destination/entities/destination.entity';
import {
	createdAtColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';

@Entity({ tableName: 'backup_purge' })
@Index({ name: 'IDX_backup_purge_next_attempt', properties: ['nextAttemptAt'] })
export class BackupPurge {
	[OptionalProps]?: 'createdAt' | 'attempts';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Destination,
		mapToPk: true,
		joinColumn: 'destinationId',
		columnType: 'uuid',
		deleteRule: 'no action',
		updateRule: 'no action',
		foreignKeyName: 'FK_backup_purge_destination',
	})
	destinationId: string;

	@Property(textColumn('folder'))
	folder: string;

	@Property(varcharColumn('appName'))
	appName: string;

	@Property({ ...integerColumn('attempts'), default: 0 })
	attempts = 0;

	@Property(timestampColumn('nextAttemptAt'))
	nextAttemptAt: Date;

	@Property(createdAtColumn)
	createdAt: Date;
}

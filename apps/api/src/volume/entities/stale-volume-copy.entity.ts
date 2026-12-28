/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Entity,
	Index,
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	booleanColumn,
	timestampColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Machine } from '../../machine/entities/machine.entity';
import { Volume } from './volume.entity';

@Entity({ tableName: 'stale_volume_copy' })
@Index({
	name: 'IDX_stale_volume_copy_next_attempt',
	properties: ['nextAttemptAt'],
})
export class StaleVolumeCopy {
	[PrimaryKeyProp]?: ['volumeId', 'machineId'];
	[OptionalProps]?: 'abandonedAt' | 'kept' | 'nextAttemptAt';

	@ManyToOne({
		entity: () => Volume,
		primary: true,
		mapToPk: true,
		joinColumn: 'volumeId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_stale_volume_copy_volume',
	})
	volumeId: string;

	@ManyToOne({
		entity: () => Machine,
		primary: true,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_stale_volume_copy_machine',
	})
	machineId: string;

	@Property({
		...timestampColumn('abandonedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	abandonedAt: Date;

	@Property({ ...booleanColumn('kept'), default: false })
	kept = false;

	@Property({
		...timestampColumn('nextAttemptAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	nextAttemptAt: Date;
}

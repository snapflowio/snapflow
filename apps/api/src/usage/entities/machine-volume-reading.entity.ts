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
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { MACHINE_USAGE_COLUMN_LENGTH } from '../../machine/constants/machine-usage.constants';
import { Machine } from '../../machine/entities/machine.entity';
import { Volume } from '../../volume/entities/volume.entity';

@Entity({ tableName: 'machine_volume_reading' })
@Unique({
	name: 'UQ_machine_volume_reading_sample',
	properties: ['machineId', 'volumeId', 'sampledAt'],
})
@Index({
	name: 'IDX_machine_volume_reading_sampled',
	properties: ['sampledAt'],
})
export class MachineVolumeReading {
	[OptionalProps]?: 'id' | 'receivedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_machine_volume_reading_machine',
	})
	machineId: string;

	@ManyToOne({
		entity: () => Volume,
		mapToPk: true,
		joinColumn: 'volumeId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_machine_volume_reading_volume',
	})
	volumeId: string;

	@Property(integerColumn('sizeGiB'))
	sizeGiB: number;

	@Property(timestampColumn('sampledAt'))
	sampledAt: Date;

	@Property({
		type: 'string',
		columnType: `varchar(${MACHINE_USAGE_COLUMN_LENGTH.SIGNATURE})`,
	})
	signature: string;

	@Property(textColumn('signerPublicKey'))
	signerPublicKey: string;

	@Property({ ...createdAtColumn, fieldName: 'receivedAt' })
	receivedAt: Date;
}

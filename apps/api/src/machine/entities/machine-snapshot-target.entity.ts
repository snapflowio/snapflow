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
	Enum,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { TemplatePreparation } from '../dto/contract/desired-image.dto';
import { MachineSnapshotTargetReason } from '../enums/machine-snapshot-target-reason.enum';
import { Machine } from './machine.entity';

@Entity({ tableName: 'machine_snapshot_target' })
@Unique({
	name: 'machine_snapshot_target_unique',
	properties: ['machineId', 'snapshotRef', 'reason'],
	where: '"requestId" is null',
})
@Index({
	name: 'IDX_machine_snapshot_target_snapshot',
	properties: ['snapshotRef', 'reason', 'createdAt'],
})
export class MachineSnapshotTarget {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_machine_snapshot_target_machine',
	})
	machineId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'snapshotRef',
	})
	snapshotRef: string;

	@Enum({
		items: () => MachineSnapshotTargetReason,
		nativeEnumName: 'machine_snapshot_target_reason_enum',
	})
	reason: MachineSnapshotTargetReason;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		nullable: true,
	})
	template: TemplatePreparation | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'registryId',
		nullable: true,
	})
	registryId: string | null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'requestId',
		nullable: true,
	})
	requestId: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;
}

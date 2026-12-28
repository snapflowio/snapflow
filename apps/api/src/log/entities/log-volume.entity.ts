/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { LOG_BUDGET } from '../constants/log.constants';
import type { BudgetedLogSourceKind } from '../types/log-source.types';

@Entity({ tableName: 'log_volume' })
@Check({ name: 'CHK_log_volume_bytes', expression: '"bytes" >= 0' })
@Check({
	name: 'CHK_log_volume_source_kind',
	expression: `"sourceKind" in (${sqlValueList(Object.keys(LOG_BUDGET.DAILY_BYTES))})`,
})
export class LogVolume {
	[PrimaryKeyProp]?: ['organizationId', 'day', 'sourceKind', 'machineId'];

	@ManyToOne({
		entity: () => Organization,
		primary: true,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_log_volume_organization',
	})
	organizationId: string;

	@PrimaryKey({ type: 'string', columnType: 'date', fieldName: 'day' })
	day: string;

	@PrimaryKey({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'sourceKind',
	})
	sourceKind: BudgetedLogSourceKind;

	@ManyToOne({
		entity: () => Machine,
		primary: true,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_log_volume_machine',
	})
	machineId: string;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'bytes',
	})
	bytes: number;
}

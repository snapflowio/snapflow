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
	Check,
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import {
	integerColumn,
	nullableColumn,
	timestampColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineThresholdMetric } from '../constants/machine-threshold.constants';

@Entity({ tableName: 'machine_threshold' })
@Check({
	name: 'CHK_machine_threshold_metric',
	expression: `"metric" in (${sqlValueList(MachineThresholdMetric)})`,
})
@Check({
	name: 'CHK_machine_threshold_limit',
	expression: `"limitPercent" between ${MACHINE_THRESHOLD_PERCENT.MINIMUM} and ${MACHINE_THRESHOLD_PERCENT.MAXIMUM}`,
})
@Check({
	name: 'CHK_machine_threshold_notified',
	expression: '"notifiedAt" is null or "exceededSince" is not null',
})
export class MachineThreshold {
	[PrimaryKeyProp]?: ['machineId', 'metric'];
	[OptionalProps]?: 'exceededSince' | 'notifiedAt';

	@ManyToOne({
		entity: () => Machine,
		primary: true,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_machine_threshold_machine',
	})
	machineId: string;

	@PrimaryKey(varcharColumn('metric'))
	metric: MachineThresholdMetric;

	@Property(nullableColumn(integerColumn('limitPercent')))
	limitPercent: number | null;

	@Property(nullableColumn(timestampColumn('exceededSince')))
	exceededSince: Date | null = null;

	@Property(nullableColumn(timestampColumn('notifiedAt')))
	notifiedAt: Date | null = null;
}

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
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { Hash } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { AutoSweepFailure } from '../../enums/auto-sweep/auto-sweep-failure.enum';
import {
	createdAtColumn,
	hashColumn,
	timestampColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'auto_sweep' })
@Check({
	name: 'CHK_auto_sweep_failure',
	expression: `"failure" in (${sqlValueList(AutoSweepFailure)})`,
})
export class AutoSweep {
	[OptionalProps]?:
		| 'lastAttemptAt'
		| 'lastTransactionHash'
		| 'failure'
		| 'createdAt'
		| 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_auto_sweep_organization',
	})
	organizationId: string;

	@Property({ ...timestampColumn('lastAttemptAt'), nullable: true })
	lastAttemptAt: Date | null = null;

	@Property({ ...hashColumn('lastTransactionHash'), nullable: true })
	lastTransactionHash: Hash | null = null;

	@Property({ ...varcharColumn('failure'), nullable: true })
	failure: AutoSweepFailure | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

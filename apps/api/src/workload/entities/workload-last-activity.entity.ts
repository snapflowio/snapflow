/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp, type Rel } from '@mikro-orm/core';
import {
	Entity,
	Index,
	OneToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { Workload } from './workload.entity';

@Entity({ tableName: 'workload_last_activity' })
@Index({
	name: 'IDX_workload_last_activity_time',
	properties: ['lastActivityAt', 'workload'],
})
export class WorkloadLastActivity {
	@OneToOne({
		entity: () => Workload,
		inversedBy: 'lastActivityAt',
		primary: true,
		owner: true,
		joinColumn: 'workloadId',
		columnType: 'varchar',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_last_activity_workload',
	})
	workload: Rel<Workload>;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'lastActivityAt',
	})
	lastActivityAt: Date;

	[PrimaryKeyProp]?: 'workload';

	get workloadId(): string {
		return this.workload.id;
	}
}

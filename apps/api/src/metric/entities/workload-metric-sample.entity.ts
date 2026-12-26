/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Workload } from '../../workload/entities/workload.entity';

const counterColumn = (fieldName: string) =>
	({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName,
	}) as const;

@Entity({ tableName: 'workload_metric_sample' })
@Unique({
	name: 'UQ_workload_metric_sample_container_time',
	properties: ['workloadId', 'container', 'sampledAt'],
})
@Index({
	name: 'IDX_workload_metric_sample_sampled_at',
	properties: ['sampledAt'],
})
@Check({
	name: 'CHK_workload_metric_sample_counters',
	expression:
		'"cpuUsageMicros" >= 0 and "memoryBytes" >= 0 and "memoryLimitBytes" >= 0 and "blockReadBytes" >= 0 and "blockWriteBytes" >= 0 and "networkRxBytes" >= 0 and "networkTxBytes" >= 0 and "pids" >= 0',
})
export class WorkloadMetricSample {
	[OptionalProps]?: 'id';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Workload,
		mapToPk: true,
		joinColumn: 'workloadId',
		columnType: 'varchar',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_metric_sample_workload',
	})
	workloadId: string;

	@Property(varcharColumn('container'))
	container: string;

	@Property(timestampColumn('sampledAt'))
	sampledAt: Date;

	@Property(counterColumn('cpuUsageMicros'))
	cpuUsageMicros: number;

	@Property(counterColumn('memoryBytes'))
	memoryBytes: number;

	@Property(counterColumn('memoryLimitBytes'))
	memoryLimitBytes: number;

	@Property(counterColumn('blockReadBytes'))
	blockReadBytes: number;

	@Property(counterColumn('blockWriteBytes'))
	blockWriteBytes: number;

	@Property(counterColumn('networkRxBytes'))
	networkRxBytes: number;

	@Property(counterColumn('networkTxBytes'))
	networkTxBytes: number;

	@Property(counterColumn('pids'))
	pids: number;
}

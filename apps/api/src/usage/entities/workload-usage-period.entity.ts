/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { uuidColumn } from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { UsageMode } from '../constants/usage-lifecycle.constants';

@Entity({ tableName: 'workload_usage_periods' })
@Index({
	name: 'UQ_workload_usage_periods_open',
	expression:
		'create unique index "UQ_workload_usage_periods_open" on "workload_usage_periods" ("workloadId") where "endAt" is null',
})
@Index({
	name: 'IDX_workload_usage_periods_customer_open',
	expression:
		'create index "IDX_workload_usage_periods_customer_open" on "workload_usage_periods" ("customerOrganizationId") where "endAt" is null',
})
@Index({
	name: 'IDX_workload_usage_periods_host_open',
	expression:
		'create index "IDX_workload_usage_periods_host_open" on "workload_usage_periods" ("hostOrganizationId") where "endAt" is null',
})
@Check({
	name: 'CHK_workload_usage_periods_assignment_generation',
	expression: '"assignmentGeneration" > 0',
})
@Check({
	name: 'CHK_workload_usage_periods_mode',
	expression: `"mode" in (${sqlValueList(UsageMode)})`,
})
@Check({
	name: 'CHK_workload_usage_periods_compute_session',
	expression: `("runningSince" is not null) = ("mode" = '${UsageMode.FULL}')`,
})
export class WorkloadUsagePeriod {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'workloadId',
	})
	workloadId: string;

	@Property({ ...uuidColumn('serviceId'), nullable: true })
	serviceId: string | null = null;

	@Property({ ...uuidColumn('environmentId'), nullable: true })
	environmentId: string | null = null;

	@Property({ ...uuidColumn('projectId'), nullable: true })
	projectId: string | null = null;

	@Property({ ...uuidColumn('sandboxId'), nullable: true })
	sandboxId: string | null = null;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_usage_periods_customer_organization',
	})
	customerOrganizationId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_usage_periods_host_organization',
	})
	hostOrganizationId: string;

	@ManyToOne({
		entity: () => WorkloadPlacement,
		mapToPk: true,
		joinColumn: 'placementId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_usage_periods_placement',
	})
	placementId: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_usage_periods_machine',
	})
	machineId: string;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'assignmentGeneration',
	})
	assignmentGeneration: number;

	@ManyToOne({
		entity: () => PlacementPrice,
		mapToPk: true,
		joinColumn: 'placementPriceId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_usage_periods_price',
	})
	placementPriceId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'mode',
	})
	mode: UsageMode;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'startAt',
	})
	startAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'endAt',
		nullable: true,
	})
	endAt: Date | null;

	@Property({
		type: 'number',
		columnType: 'double precision',
	})
	cpu: number;

	@Property({
		type: 'number',
		columnType: 'double precision',
	})
	gpu: number;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'gpu_type',
		nullable: true,
	})
	gpuType: GpuType | null;

	@Property({
		type: 'number',
		columnType: 'double precision',
	})
	mem: number;

	@Property({
		type: 'number',
		columnType: 'double precision',
	})
	disk: number;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'minimumMillis',
		default: 0,
	})
	minimumMillis = 0;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'runningSince',
		nullable: true,
	})
	runningSince: Date | null = null;
}

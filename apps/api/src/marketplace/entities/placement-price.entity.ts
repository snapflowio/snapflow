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
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	integerColumn,
	nullableColumn,
	timestampColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { Organization } from '../../organization/entities/organization.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { PlacementKind } from '../enums/placement-kind.enum';
import { PriceEndReason } from '../enums/price-end-reason.enum';
import { marketplaceMoneyColumn } from '../utils/marketplace-money-column.util';
import { MachinePriceCard } from './machine-price-card.entity';

const OPEN_PRICE = '"endedAt" is null';

const PLACEMENT_RATE_PAIRS = [
	['supplyVcpuHourMicroUsd', 'priceVcpuHourMicroUsd'],
	['supplyMemoryGibHourMicroUsd', 'priceMemoryGibHourMicroUsd'],
	['supplyGpuHourMicroUsd', 'priceGpuHourMicroUsd'],
	['supplyDiskGibMonthMicroUsd', 'priceDiskGibMonthMicroUsd'],
] as const;

@Entity({ tableName: 'placement_price' })
@Unique({
	name: 'UQ_placement_price_open',
	properties: ['workloadId'],
	where: OPEN_PRICE,
})
@Index({
	name: 'IDX_placement_price_workload',
	properties: ['workloadId'],
})
@Index({
	name: 'IDX_placement_price_machine_open',
	properties: ['machineId'],
	where: OPEN_PRICE,
})
@Index({
	name: 'IDX_placement_price_price_increase',
	properties: ['priceIncreaseAt'],
	where: `${OPEN_PRICE} and "priceIncreaseAt" is not null`,
})
@Check({
	name: 'CHK_placement_price_parties',
	expression: '"customerOrganizationId" <> "hostOrganizationId"',
})
@Check({
	name: 'CHK_placement_price_rates',
	expression: PLACEMENT_RATE_PAIRS.map(
		([supply, price]) => `"${supply}" >= 0 and "${supply}" <= "${price}"`
	).join(' and '),
})
@Check({
	name: 'CHK_placement_price_end',
	expression: '("endedAt" is null) = ("endReason" is null)',
})
@Check({
	name: 'CHK_placement_price_end_reason',
	expression: `"endReason" is null or "endReason" in (${sqlValueList(PriceEndReason)})`,
})
@Check({
	name: 'CHK_placement_price_increase',
	expression: '("priceIncreaseAt" is null) = ("priceIncreaseCardId" is null)',
})
@Check({
	name: 'CHK_placement_price_reprice_attempts',
	expression: '"repriceAttempts" >= 0',
})
@Check({
	name: 'CHK_placement_price_placement_kind',
	expression: `"placementKind" in (${sqlValueList(PlacementKind)})`,
})
@Check({
	name: 'CHK_placement_price_cpu_class',
	expression: `"cpuClass" in (${sqlValueList(CpuClass)})`,
})
@Check({
	name: 'CHK_placement_price_shape',
	expression:
		'"cpu" >= 0 and "memoryGib" >= 0 and "diskGib" >= 0 and "gpu" >= 0',
})
export class PlacementPrice {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Workload,
		mapToPk: true,
		joinColumn: 'workloadId',
		columnType: 'varchar',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_workload',
	})
	workloadId: string;

	@ManyToOne({
		entity: () => WorkloadPlacement,
		mapToPk: true,
		joinColumn: 'placementId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_placement',
	})
	placementId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_customer_organization',
	})
	customerOrganizationId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_host_organization',
	})
	hostOrganizationId: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_machine',
	})
	machineId: string;

	@ManyToOne({
		entity: () => MachinePriceCard,
		mapToPk: true,
		joinColumn: 'priceCardId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_price_card',
	})
	priceCardId: string;

	@Property(marketplaceMoneyColumn('supplyVcpuHourMicroUsd'))
	supplyVcpuHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('supplyMemoryGibHourMicroUsd'))
	supplyMemoryGibHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('supplyGpuHourMicroUsd'))
	supplyGpuHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('supplyDiskGibMonthMicroUsd'))
	supplyDiskGibMonthMicroUsd: string;

	@Property(marketplaceMoneyColumn('priceVcpuHourMicroUsd'))
	priceVcpuHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('priceMemoryGibHourMicroUsd'))
	priceMemoryGibHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('priceGpuHourMicroUsd'))
	priceGpuHourMicroUsd: string;

	@Property(marketplaceMoneyColumn('priceDiskGibMonthMicroUsd'))
	priceDiskGibMonthMicroUsd: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'placementKind',
	})
	placementKind: PlacementKind;

	@Property(nullableColumn(marketplaceMoneyColumn('maxHourlyPriceMicroUsd')))
	maxHourlyPriceMicroUsd: string | null = null;

	@Property(integerColumn('cpu'))
	cpu: number;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'cpuClass',
	})
	cpuClass: CpuClass;

	@Property(integerColumn('memoryGib'))
	memoryGib: number;

	@Property(integerColumn('diskGib'))
	diskGib: number;

	@Property(integerColumn('gpu'))
	gpu: number;

	@Property({ type: 'boolean', fieldName: 'wholeMachine', default: false })
	wholeMachine = false;

	@Property({ type: 'boolean', fieldName: 'interruptible', default: false })
	interruptible = false;

	@Property(timestampColumn('startedAt'))
	startedAt: Date;

	@Property(nullableColumn(timestampColumn('priceIncreaseAt')))
	priceIncreaseAt: Date | null = null;

	@ManyToOne({
		entity: () => MachinePriceCard,
		mapToPk: true,
		joinColumn: 'priceIncreaseCardId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_placement_price_price_increase_card',
	})
	priceIncreaseCardId: string | null = null;

	@Property({ ...integerColumn('repriceAttempts'), default: 0 })
	repriceAttempts = 0;

	@Property(nullableColumn(timestampColumn('repriceRetryAt')))
	repriceRetryAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('endedAt')))
	endedAt: Date | null = null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'endReason',
		nullable: true,
	})
	endReason: PriceEndReason | null = null;
}

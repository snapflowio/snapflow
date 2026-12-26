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
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachinePriceCard } from '../../marketplace/entities/machine-price-card.entity';
import { marketplaceMoneyColumn } from '../../marketplace/utils/marketplace-money-column.util';
import { Organization } from '../../organization/entities/organization.entity';
import { PaymentChannelCharge } from '../../settlement/entities/channels/payment-channel-charge.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { INITIAL_RECONCILE_ATTEMPTS } from '../constants/usage-accounting.constants';

@Entity({ tableName: 'volume_usage_period' })
@Index({
	name: 'UQ_volume_usage_period_open',
	expression:
		'create unique index "UQ_volume_usage_period_open" on "volume_usage_period" ("volumeId") where "endAt" is null',
})
@Index({
	name: 'IDX_volume_usage_period_customer_open',
	expression:
		'create index "IDX_volume_usage_period_customer_open" on "volume_usage_period" ("customerOrganizationId") where "endAt" is null',
})
@Index({
	name: 'IDX_volume_usage_period_reconcile',
	expression:
		'create index "IDX_volume_usage_period_reconcile" on "volume_usage_period" ("nextReconcileAt", "id") where "nextReconcileAt" is not null',
})
@Index({
	name: 'IDX_volume_usage_period_charge',
	properties: ['paymentChannelChargeId'],
})
@Index({
	name: 'IDX_volume_usage_period_machine',
	properties: ['machineId', 'volumeId', 'endAt'],
})
@Check({
	name: 'CHK_volume_usage_period_window',
	expression: '"endAt" is null or "endAt" > "startAt"',
})
@Check({
	name: 'CHK_volume_usage_period_size',
	expression: '"sizeGiB" > 0',
})
@Check({
	name: 'CHK_volume_usage_period_rates',
	expression:
		'"supplyDiskGibMonthMicroUsd" >= 0 and "supplyDiskGibMonthMicroUsd" <= "priceDiskGibMonthMicroUsd"',
})
@Check({
	name: 'CHK_volume_usage_period_reconcile',
	expression: '"nextReconcileAt" is null or "endAt" is not null',
})
export class VolumeUsagePeriod {
	[OptionalProps]?: 'id' | 'createdAt' | 'reconcileAttempts';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Volume,
		mapToPk: true,
		joinColumn: 'volumeId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_volume',
	})
	volumeId: string;

	@Property(nullableColumn(uuidColumn('serviceId')))
	serviceId: string | null;

	@Property(nullableColumn(uuidColumn('environmentId')))
	environmentId: string | null;

	@Property(nullableColumn(uuidColumn('projectId')))
	projectId: string | null;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_customer_organization',
	})
	customerOrganizationId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_host_organization',
	})
	hostOrganizationId: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_machine',
	})
	machineId: string;

	@Property(integerColumn('sizeGiB'))
	sizeGiB: number;

	@ManyToOne({
		entity: () => MachinePriceCard,
		mapToPk: true,
		joinColumn: 'priceCardId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_price_card',
	})
	priceCardId: string;

	@Property(marketplaceMoneyColumn('supplyDiskGibMonthMicroUsd'))
	supplyDiskGibMonthMicroUsd: string;

	@Property(marketplaceMoneyColumn('priceDiskGibMonthMicroUsd'))
	priceDiskGibMonthMicroUsd: string;

	@ManyToOne({
		entity: () => PaymentChannelCharge,
		mapToPk: true,
		joinColumn: 'paymentChannelChargeId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_volume_usage_period_payment_channel_charge',
	})
	paymentChannelChargeId: string;

	@Property(timestampColumn('startAt'))
	startAt: Date;

	@Property(nullableColumn(timestampColumn('endAt')))
	endAt: Date | null = null;

	@Property({
		...integerColumn('reconcileAttempts'),
		default: INITIAL_RECONCILE_ATTEMPTS,
	})
	reconcileAttempts = INITIAL_RECONCILE_ATTEMPTS;

	@Property(nullableColumn(timestampColumn('nextReconcileAt')))
	nextReconcileAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;
}

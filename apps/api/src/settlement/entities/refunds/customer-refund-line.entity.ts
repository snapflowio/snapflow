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
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import { Organization } from '../../../organization/entities/organization.entity';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	uuidPrimaryKey,
} from '../../utils/settlement-columns.util';
import { PaymentChannelCharge } from '../channels/payment-channel-charge.entity';
import { CustomerRefund } from './customer-refund.entity';

@Entity({ tableName: 'customer_refund_line' })
@Unique({
	name: 'UQ_customer_refund_line_charge',
	properties: ['customerRefundId', 'chargeId'],
})
@Index({
	name: 'IDX_customer_refund_line_charge',
	properties: ['chargeId'],
})
@Check({
	name: 'CHK_customer_refund_line_amounts',
	expression:
		'"amountMicroUsd" > 0 and "supplyReleasedMicroUsd" >= 0 and "reclaimedMicroUsd" >= 0 and "supplyReleasedMicroUsd" + "reclaimedMicroUsd" <= "amountMicroUsd"',
})
@Check({
	name: 'CHK_customer_refund_line_host',
	expression:
		'num_nulls("hostOrganizationId", "hostAddress") in (0, 2) and ("hostAddress" is not null or "supplyReleasedMicroUsd" + "reclaimedMicroUsd" = 0)',
})
export class CustomerRefundLine {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => CustomerRefund,
		mapToPk: true,
		joinColumn: 'customerRefundId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_customer_refund_line_refund',
	})
	customerRefundId: string;

	@ManyToOne({
		entity: () => PaymentChannelCharge,
		mapToPk: true,
		joinColumn: 'chargeId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_customer_refund_line_charge',
	})
	chargeId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_customer_refund_line_host_organization',
	})
	hostOrganizationId: string | null;

	@Property({ ...addressColumn('hostAddress'), nullable: true })
	hostAddress: Address | null;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(amountColumn('supplyReleasedMicroUsd'))
	supplyReleasedMicroUsd: string;

	@Property(amountColumn('reclaimedMicroUsd'))
	reclaimedMicroUsd: string;

	@Property(createdAtColumn)
	createdAt: Date;
}

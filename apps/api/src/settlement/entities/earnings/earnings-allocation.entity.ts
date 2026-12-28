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
	amountColumn,
	createdAtColumn,
	uuidPrimaryKey,
} from '../../utils/settlement-columns.util';
import { PaymentChannelCharge } from '../channels/payment-channel-charge.entity';
import { EarningsPostingItem } from './earnings-posting-item.entity';

@Entity({ tableName: 'earnings_allocation' })
@Index({
	name: 'IDX_earnings_allocation_item',
	properties: ['postingItemId'],
})
@Index({
	name: 'IDX_earnings_allocation_charge',
	properties: ['chargeId'],
})
@Check({
	name: 'CHK_earnings_allocation_amount',
	expression: '"amountMicroUsd" > 0',
})
export class EarningsAllocation {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => EarningsPostingItem,
		mapToPk: true,
		joinColumn: 'postingItemId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_allocation_posting_item',
	})
	postingItemId: string;

	@ManyToOne({
		entity: () => PaymentChannelCharge,
		mapToPk: true,
		joinColumn: 'chargeId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_allocation_charge',
	})
	chargeId: string;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(createdAtColumn)
	createdAt: Date;
}

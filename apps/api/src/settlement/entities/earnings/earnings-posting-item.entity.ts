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
import type { Address } from 'viem';
import { Machine } from '../../../machine/entities/machine.entity';
import { Organization } from '../../../organization/entities/organization.entity';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	timestampColumn,
	uuidPrimaryKey,
} from '../../utils/settlement-columns.util';
import { EarningsPosting } from './earnings-posting.entity';

@Entity({ tableName: 'earnings_posting_item' })
@Index({
	name: 'IDX_earnings_posting_item_posting',
	properties: ['postingId'],
})
@Index({
	name: 'IDX_earnings_posting_item_host',
	properties: ['hostOrganizationId', 'createdAt'],
})
@Index({
	name: 'IDX_earnings_posting_item_host_address',
	properties: ['hostAddress', 'createdAt'],
})
@Check({
	name: 'CHK_earnings_posting_item_amount',
	expression: '"amountMicroUsd" > 0',
})
export class EarningsPostingItem {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => EarningsPosting,
		mapToPk: true,
		joinColumn: 'postingId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_posting_item_posting',
	})
	postingId: string;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_posting_item_host_organization',
	})
	hostOrganizationId: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_posting_item_machine',
	})
	machineId: string;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(timestampColumn('unlockAt'))
	unlockAt: Date;

	@Property(createdAtColumn)
	createdAt: Date;
}

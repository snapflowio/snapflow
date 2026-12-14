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
import { User } from '../../user/entities/user.entity';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
} from '../utils/settlement-columns.util';
import { EscrowEvent } from './escrow-event.entity';

@Entity({ tableName: 'sanctions_hold' })
@Unique({
	name: 'UQ_sanctions_hold_escrow_event',
	properties: ['escrowEventId'],
})
@Index({
	name: 'IDX_sanctions_hold_active_customer',
	properties: ['chainId', 'contractAddress', 'customerAddress'],
	where: '"releasedAt" is null',
})
@Check({
	name: 'CHK_sanctions_hold_amount',
	expression: '"amountMicroUsd" > 0',
})
@Check({
	name: 'CHK_sanctions_hold_release',
	expression: '"releasedAt" is not null or "releasedByUserId" is null',
})
export class SanctionsHold {
	[OptionalProps]?: 'id' | 'createdAt' | 'releasedAt' | 'releasedByUserId';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => EscrowEvent,
		mapToPk: true,
		joinColumn: 'escrowEventId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_hold_escrow_event',
	})
	escrowEventId: string;

	@Property({ type: 'integer', columnType: 'integer', fieldName: 'chainId' })
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(uuidColumn('organizationId'))
	organizationId: string;

	@Property(addressColumn('customerAddress'))
	customerAddress: Address;

	@Property(addressColumn('payerAddress'))
	payerAddress: Address;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property({ ...timestampColumn('releasedAt'), nullable: true })
	releasedAt: Date | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'releasedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_hold_released_by',
	})
	releasedByUserId: string | null;
}

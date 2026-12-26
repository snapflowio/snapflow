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
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	integerColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'escrow_auto_sweep' })
@Unique({
	name: 'UQ_escrow_auto_sweep_customer',
	properties: ['chainId', 'contractAddress', 'customerAddress'],
})
@Check({
	name: 'CHK_escrow_auto_sweep_amounts',
	expression:
		'"reserveMicroUsd" >= 0 and "minAmountMicroUsd" > 0 and "maxRelayFeeMicroUsd" >= 0',
})
export class EscrowAutoSweep {
	[OptionalProps]?:
		| 'id'
		| 'lastSweptAt'
		| 'termsSetAt'
		| 'createdAt'
		| 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(addressColumn('customerAddress'))
	customerAddress: Address;

	@Property(amountColumn('reserveMicroUsd'))
	reserveMicroUsd: string;

	@Property(amountColumn('minAmountMicroUsd'))
	minAmountMicroUsd: string;

	@Property(amountColumn('maxRelayFeeMicroUsd'))
	maxRelayFeeMicroUsd: string;

	@Property({ ...timestampColumn('termsSetAt'), defaultRaw: 'now()' })
	termsSetAt: Date;

	@Property({ ...timestampColumn('lastSweptAt'), nullable: true })
	lastSweptAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

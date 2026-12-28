/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import {
	addressColumn,
	timestampColumn,
	updatedAtColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'escrow_contract_state' })
export class EscrowContractState {
	[OptionalProps]?: 'updatedAt';
	[PrimaryKeyProp]?: ['chainId', 'contractAddress'];

	@PrimaryKey({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'chainId',
		autoincrement: false,
	})
	chainId: number;

	@PrimaryKey(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property({ ...timestampColumn('claimsFrozenSince'), nullable: true })
	claimsFrozenSince: Date | null;

	@Property({ ...timestampColumn('claimsFrozenUntil'), nullable: true })
	claimsFrozenUntil: Date | null;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'claimsFrozenSeconds',
	})
	claimsFrozenSeconds: number;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

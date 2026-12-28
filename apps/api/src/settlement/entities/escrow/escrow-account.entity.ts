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
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { AccountSuspensionReason } from '../../enums/escrow/account-suspension-reason.enum';
import {
	addressColumn,
	amountColumn,
	booleanColumn,
	createdAtColumn,
	integerColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'escrow_account' })
@Unique({
	name: 'UQ_escrow_account_address',
	properties: ['chainId', 'contractAddress', 'address'],
})
@Check({
	name: 'CHK_escrow_account_amounts',
	expression: '"freeMicroUsd" >= 0 and "pendingMicroUsd" >= 0',
})
@Check({
	name: 'CHK_escrow_account_suspension',
	expression: `("suspensionEndsAt" is null) = ("suspensionReason" is null) and ("suspensionReason" is null or "suspensionReason" in (${sqlValueList(AccountSuspensionReason)})) and ("suspensionEndsAt" is null or "suspensionUsed")`,
})
export class EscrowAccount {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt' | 'suspensionUsed';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(addressColumn('address'))
	address: Address;

	@Property(amountColumn('freeMicroUsd'))
	freeMicroUsd: string;

	@Property(amountColumn('pendingMicroUsd'))
	pendingMicroUsd: string;

	@Property({ ...timestampColumn('withdrawalUnlockAt'), nullable: true })
	withdrawalUnlockAt: Date | null;

	@Property({ ...timestampColumn('suspensionEndsAt'), nullable: true })
	suspensionEndsAt: Date | null;

	@Property({ ...varcharColumn('suspensionReason'), nullable: true })
	suspensionReason: AccountSuspensionReason | null;

	@Property({ ...booleanColumn('suspensionUsed'), default: false })
	suspensionUsed: boolean;

	@Property({ ...timestampColumn('depositDeniedAt'), nullable: true })
	depositDeniedAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

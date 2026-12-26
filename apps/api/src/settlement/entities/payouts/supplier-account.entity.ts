/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, OptionalProps } from '@mikro-orm/core';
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
import { Machine } from '../../../machine/entities/machine.entity';
import { Organization } from '../../../organization/entities/organization.entity';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	integerColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'supplier_account' })
@Unique({
	name: 'UQ_supplier_account_host',
	properties: ['chainId', 'contractAddress', 'hostAddress'],
})
@Index({
	name: 'IDX_supplier_account_host_organization',
	properties: ['hostOrganizationId'],
})
@Index({ name: 'IDX_supplier_account_machine', properties: ['machineId'] })
@Index({
	name: 'IDX_supplier_account_unlock',
	expression:
		'create index "IDX_supplier_account_unlock" on "supplier_account" ("nextUnlockAt", "id") where "lockedMicroUsd" > 0',
})
@Check({
	name: 'CHK_supplier_account_amounts',
	expression:
		'"lockedMicroUsd" >= 0 and "availableMicroUsd" >= 0 and "postedTotalMicroUsd" >= 0 and "withdrawnTotalMicroUsd" >= 0',
})
@Check({
	name: 'CHK_supplier_account_payout_change',
	expression:
		'("pendingPayoutAddress" is null) = ("pendingEffectiveAt" is null)',
})
export class SupplierAccount {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_supplier_account_host_organization',
	})
	hostOrganizationId: string | null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_supplier_account_machine',
	})
	machineId: string | null;

	@Property(amountColumn('lockedMicroUsd'))
	lockedMicroUsd: string;

	@Property(amountColumn('availableMicroUsd'))
	availableMicroUsd: string;

	@Property({ ...timestampColumn('nextUnlockAt'), nullable: true })
	nextUnlockAt: Date | null;

	@Property(amountColumn('postedTotalMicroUsd'))
	postedTotalMicroUsd: string;

	@Property(amountColumn('withdrawnTotalMicroUsd'))
	withdrawnTotalMicroUsd: string;

	@Property({ ...addressColumn('payoutAddress'), nullable: true })
	payoutAddress: Address | null;

	@Property({ ...addressColumn('pendingPayoutAddress'), nullable: true })
	pendingPayoutAddress: Address | null;

	@Property({ ...timestampColumn('pendingEffectiveAt'), nullable: true })
	pendingEffectiveAt: Date | null;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'syncedBlock',
	})
	syncedBlock: number;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

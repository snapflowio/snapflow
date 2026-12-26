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
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import { SanctionsStatus } from '../../enums/sanctions/sanctions-status.enum';
import {
	addressColumn,
	timestampColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'payment_wallet' })
@Unique({
	name: 'UQ_payment_wallet_organization',
	properties: ['organizationId'],
})
@Unique({
	name: 'UQ_payment_wallet_address',
	properties: ['address'],
})
@Check({
	name: 'CHK_payment_wallet_sanctions_status',
	expression: `"sanctionsStatus" in (${sqlValueList(SanctionsStatus)})`,
})
export class PaymentWallet {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_wallet_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'linkedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_wallet_linked_by_user',
	})
	linkedByUserId: string | null;

	@Property(addressColumn('address'))
	address: Address;

	@Property(timestampColumn('verifiedAt'))
	verifiedAt: Date;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'sanctionsStatus',
	})
	sanctionsStatus: SanctionsStatus;

	@Property({ ...timestampColumn('sanctionsCheckedAt'), nullable: true })
	sanctionsCheckedAt: Date | null;

	@Property({
		...timestampColumn('createdAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		...timestampColumn('updatedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;
}

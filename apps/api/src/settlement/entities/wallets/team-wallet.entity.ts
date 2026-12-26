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
import { RecoveryOwnerKind } from '../../enums/wallets/recovery-owner-kind.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import {
	addressColumn,
	createdAtColumn,
	integerColumn,
	timestampColumn,
	uint256Column,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'team_wallet' })
@Unique({
	name: 'UQ_team_wallet_organization',
	properties: ['organizationId'],
})
@Unique({
	name: 'UQ_team_wallet_safe',
	properties: ['chainId', 'safeAddress'],
})
@Check({
	name: 'CHK_team_wallet_recovery_status',
	expression: `"recoveryStatus" in (${sqlValueList(RecoveryStatus)})`,
})
@Check({
	name: 'CHK_team_wallet_recovery_owner_kind',
	expression: `"recoveryOwnerKind" is null or "recoveryOwnerKind" in (${sqlValueList(RecoveryOwnerKind)})`,
})
export class TeamWallet {
	[OptionalProps]?: 'id' | 'custodyCheckFailedAt' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_team_wallet_organization',
	})
	organizationId: string | null;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(uint256Column('saltNonce'))
	saltNonce: string;

	@Property(addressColumn('initialOwnerAddress'))
	initialOwnerAddress: Address;

	@Property(addressColumn('safeAddress'))
	safeAddress: Address;

	@Property({ ...timestampColumn('deployedAt'), nullable: true })
	deployedAt: Date | null;

	@Property(varcharColumn('recoveryStatus'))
	recoveryStatus: RecoveryStatus;

	@Property({ ...addressColumn('recoveryOwnerAddress'), nullable: true })
	recoveryOwnerAddress: Address | null;

	@Property({ ...varcharColumn('recoveryOwnerKind'), nullable: true })
	recoveryOwnerKind: RecoveryOwnerKind | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_team_wallet_created_by_user',
	})
	createdByUserId: string | null;

	@Property({ ...timestampColumn('custodyCheckFailedAt'), nullable: true })
	custodyCheckFailedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

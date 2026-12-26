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
import type { Address, Hex } from 'viem';
import { Passkey } from '../../../auth/entities/passkey.entity';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { User } from '../../../user/entities/user.entity';
import { TeamWalletOwnerStatus } from '../../enums/wallets/team-wallet-owner-status.enum';
import {
	addressColumn,
	createdAtColumn,
	hashColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { TeamWallet } from './team-wallet.entity';

const userColumn = (joinColumn: string, foreignKeyName: string) =>
	({
		entity: () => User,
		mapToPk: true,
		joinColumn,
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName,
	}) as const;

@Entity({ tableName: 'team_wallet_owner' })
@Unique({
	name: 'UQ_team_wallet_owner_signer',
	properties: ['teamWalletId', 'signerAddress'],
})
@Check({
	name: 'CHK_team_wallet_owner_status',
	expression: `"status" in (${sqlValueList(TeamWalletOwnerStatus)})`,
})
export class TeamWalletOwner {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => TeamWallet,
		mapToPk: true,
		joinColumn: 'teamWalletId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_team_wallet_owner_team_wallet',
	})
	teamWalletId: string;

	@ManyToOne(userColumn('userId', 'FK_team_wallet_owner_user'))
	userId: string | null;

	@ManyToOne({
		entity: () => Passkey,
		mapToPk: true,
		joinColumn: 'passkeyId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_team_wallet_owner_passkey',
	})
	passkeyId: string | null;

	@Property(addressColumn('signerAddress'))
	signerAddress: Address;

	@Property(hashColumn('publicKeyX'))
	publicKeyX: Hex;

	@Property(hashColumn('publicKeyY'))
	publicKeyY: Hex;

	@Property(textColumn('verifiers'))
	verifiers: Hex;

	@Property(varcharColumn('status'))
	status: TeamWalletOwnerStatus;

	@ManyToOne(
		userColumn('requestedByUserId', 'FK_team_wallet_owner_requested_by_user')
	)
	requestedByUserId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

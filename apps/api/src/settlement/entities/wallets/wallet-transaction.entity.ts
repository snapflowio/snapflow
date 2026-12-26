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
import type { Address, Hash, Hex } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { User } from '../../../user/entities/user.entity';
import { RecoveryOwnerKind } from '../../enums/wallets/recovery-owner-kind.enum';
import { WalletTransactionStatus } from '../../enums/wallets/wallet-transaction-status.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { TeamWallet } from './team-wallet.entity';

@Entity({ tableName: 'wallet_transaction' })
@Unique({
	name: 'UQ_wallet_transaction_safe_tx_hash',
	properties: ['teamWalletId', 'safeTxHash'],
})
@Index({
	name: 'IDX_wallet_transaction_wallet_created',
	properties: ['teamWalletId', 'createdAt'],
})
@Index({
	name: 'IDX_wallet_transaction_open',
	expression: `create index "IDX_wallet_transaction_open" on "wallet_transaction" ("createdAt") where "status" in ('${WalletTransactionStatus.QUEUED}', '${WalletTransactionStatus.SENT}')`,
})
@Check({
	name: 'CHK_wallet_transaction_status',
	expression: `"status" in (${sqlValueList(WalletTransactionStatus)})`,
})
@Check({
	name: 'CHK_wallet_transaction_recovery_owner_kind',
	expression: `"recoveryOwnerKind" is null or "recoveryOwnerKind" in (${sqlValueList(RecoveryOwnerKind)})`,
})
export class WalletTransaction {
	[OptionalProps]?: 'id' | 'relayAttempts' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => TeamWallet,
		mapToPk: true,
		joinColumn: 'teamWalletId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_wallet_transaction_team_wallet',
	})
	teamWalletId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'submittedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_wallet_transaction_submitted_by_user',
	})
	submittedByUserId: string | null;

	@Property(addressColumn('signerAddress'))
	signerAddress: Address;

	@Property(hashColumn('signerPublicKeyX'))
	signerPublicKeyX: Hex;

	@Property(hashColumn('signerPublicKeyY'))
	signerPublicKeyY: Hex;

	@Property(textColumn('signerVerifiers'))
	signerVerifiers: Hex;

	@Property(amountColumn('safeNonce'))
	safeNonce: string;

	@Property(addressColumn('to'))
	to: Address;

	@Property(textColumn('data'))
	data: Hex;

	@Property(integerColumn('operation'))
	operation: number;

	@Property(hashColumn('safeTxHash'))
	safeTxHash: Hash;

	@Property(amountColumn('feeMicroUsd'))
	feeMicroUsd: string;

	@Property({ ...amountColumn('feePaidMicroUsd'), nullable: true })
	feePaidMicroUsd: string | null;

	@Property(textColumn('signatures'))
	signatures: Hex;

	@Property({ ...varcharColumn('recoveryOwnerKind'), nullable: true })
	recoveryOwnerKind: RecoveryOwnerKind | null;

	@Property({ ...addressColumn('recoveryOwnerAddress'), nullable: true })
	recoveryOwnerAddress: Address | null;

	@Property(varcharColumn('status'))
	status: WalletTransactionStatus;

	@Property({ ...hashColumn('transactionHash'), nullable: true })
	transactionHash: Hash | null;

	@Property({ ...textColumn('error'), nullable: true })
	error: string | null;

	@Property({ ...integerColumn('relayAttempts'), default: 0 })
	relayAttempts: number;

	@Property({ ...timestampColumn('relayAttemptedAt'), nullable: true })
	relayAttemptedAt: Date | null = null;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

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
import type { Address, Hash } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { HostWithdrawalSource } from '../../enums/payouts/host-withdrawal-source.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	integerColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SettlementTransaction } from '../settlement-transaction.entity';

@Entity({ tableName: 'host_withdrawal' })
@Unique({
	name: 'UQ_host_withdrawal_log',
	properties: ['chainId', 'txHash', 'logIndex'],
})
@Index({
	name: 'IDX_host_withdrawal_host',
	properties: ['hostOrganizationId', 'blockTime'],
})
@Index({
	name: 'IDX_host_withdrawal_host_address',
	properties: ['hostAddress', 'blockTime'],
})
@Check({
	name: 'CHK_host_withdrawal_source',
	expression: `"source" in (${sqlValueList(HostWithdrawalSource)})`,
})
@Check({
	name: 'CHK_host_withdrawal_amounts',
	expression: '"amountMicroUsd" > 0 and "relayFeeMicroUsd" >= 0',
})
export class HostWithdrawal {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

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
		foreignKeyName: 'FK_host_withdrawal_host_organization',
	})
	hostOrganizationId: string | null;

	@Property(addressColumn('payoutAddress'))
	payoutAddress: Address;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(amountColumn('relayFeeMicroUsd'))
	relayFeeMicroUsd: string;

	@Property(varcharColumn('source'))
	source: HostWithdrawalSource;

	@ManyToOne({
		entity: () => SettlementTransaction,
		mapToPk: true,
		joinColumn: 'transactionId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_withdrawal_transaction',
	})
	transactionId: string | null;

	@Property(hashColumn('txHash'))
	txHash: Hash;

	@Property(integerColumn('logIndex'))
	logIndex: number;

	@Property(timestampColumn('blockTime'))
	blockTime: Date;

	@Property(createdAtColumn)
	createdAt: Date;
}

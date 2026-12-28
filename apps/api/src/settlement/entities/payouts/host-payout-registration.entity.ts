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
} from '@mikro-orm/decorators/legacy';
import type { Address, Hex } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { HostPayoutRegistrationStatus } from '../../enums/payouts/host-payout-registration-status.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SettlementTransaction } from '../settlement-transaction.entity';

@Entity({ tableName: 'host_payout_registration' })
@Index({
	name: 'UQ_host_payout_registration_open',
	expression: `create unique index "UQ_host_payout_registration_open" on "host_payout_registration" ("chainId", "contractAddress", "hostAddress") where "status" in ('${HostPayoutRegistrationStatus.QUEUED}', '${HostPayoutRegistrationStatus.SENT}')`,
})
@Index({
	name: 'IDX_host_payout_registration_machine',
	properties: ['machineId', 'createdAt'],
})
@Index({
	name: 'IDX_host_payout_registration_transaction',
	properties: ['transactionId'],
})
@Check({
	name: 'CHK_host_payout_registration_status',
	expression: `"status" in (${sqlValueList(HostPayoutRegistrationStatus)})`,
})
export class HostPayoutRegistration {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_payout_registration_machine',
	})
	machineId: string;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@Property(addressColumn('payoutAddress'))
	payoutAddress: Address;

	@Property(amountColumn('nonce'))
	nonce: string;

	@Property(timestampColumn('deadline'))
	deadline: Date;

	@Property(textColumn('signature'))
	signature: Hex;

	@Property(varcharColumn('status'))
	status: HostPayoutRegistrationStatus;

	@ManyToOne({
		entity: () => SettlementTransaction,
		mapToPk: true,
		joinColumn: 'transactionId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_payout_registration_transaction',
	})
	transactionId: string | null;

	@Property({ ...textColumn('error'), nullable: true })
	error: string | null;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

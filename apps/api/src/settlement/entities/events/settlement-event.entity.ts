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
import type { Address, Hash, Hex } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { SETTLEMENT_EVENT_KINDS } from '../../enums/escrow/escrow-event-kind.enum';
import { SettlementContract } from '../../enums/settlement-contract.enum';
import type {
	EscrowEventKind,
	EscrowMovement,
	StoredEscrowArgs,
} from '../../types/escrow.types';
import type { ProjectionUndo } from '../../types/projection-undo.types';
import {
	addressColumn,
	createdAtColumn,
	hashColumn,
	integerColumn,
	jsonColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

const organizationColumn = (joinColumn: string, foreignKeyName: string) =>
	({
		entity: () => Organization,
		mapToPk: true,
		joinColumn,
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName,
	}) as const;

@Entity({ tableName: 'settlement_event' })
@Unique({
	name: 'UQ_settlement_event_log',
	properties: ['chainId', 'transactionHash', 'logIndex'],
})
@Index({
	name: 'IDX_settlement_event_customer_organization',
	properties: ['customerOrganizationId', 'blockNumber', 'logIndex'],
})
@Index({
	name: 'IDX_settlement_event_host_organization',
	properties: ['hostOrganizationId', 'blockNumber', 'logIndex'],
})
@Index({
	name: 'IDX_settlement_event_customer_address',
	properties: ['customerAddress'],
})
@Index({
	name: 'IDX_settlement_event_host_address',
	properties: ['hostAddress'],
})
@Index({
	name: 'IDX_settlement_event_channel',
	properties: ['chainId', 'contractAddress', 'channelId'],
})
@Index({
	name: 'IDX_settlement_event_kind',
	properties: ['chainId', 'contract', 'kind', 'blockNumber'],
})
@Index({
	name: 'IDX_settlement_event_unprocessed',
	properties: ['chainId', 'contractAddress', 'blockNumber'],
	where: '"processedAt" is null',
})
@Index({
	name: 'IDX_settlement_event_undo',
	properties: ['chainId', 'blockNumber', 'logIndex'],
	where: '"undo" is not null',
})
@Check({
	name: 'CHK_settlement_event_kind',
	expression: `"kind" in (${sqlValueList(SETTLEMENT_EVENT_KINDS)})`,
})
@Check({
	name: 'CHK_settlement_event_contract',
	expression: `"contract" in (${sqlValueList(SettlementContract)})`,
})
export class SettlementEvent {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(varcharColumn('contract'))
	contract: SettlementContract;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(hashColumn('transactionHash'))
	transactionHash: Hash;

	@Property(integerColumn('logIndex'))
	logIndex: number;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'blockNumber',
	})
	blockNumber: number;

	@Property(hashColumn('blockHash'))
	blockHash: Hash;

	@Property(timestampColumn('blockTimestamp'))
	blockTimestamp: Date;

	@Property(varcharColumn('kind'))
	kind: EscrowEventKind;

	@Property(jsonColumn('args'))
	args: StoredEscrowArgs;

	@Property({ ...addressColumn('customerAddress'), nullable: true })
	customerAddress: Address | null;

	@Property({ ...addressColumn('hostAddress'), nullable: true })
	hostAddress: Address | null;

	@Property({ ...hashColumn('channelId'), nullable: true })
	channelId: Hex | null;

	@Property(jsonColumn('movements'))
	movements: EscrowMovement[];

	@Property({ ...jsonColumn('undo'), nullable: true })
	undo: ProjectionUndo[] | null;

	@ManyToOne(
		organizationColumn(
			'customerOrganizationId',
			'FK_settlement_event_customer_organization'
		)
	)
	customerOrganizationId: string | null;

	@ManyToOne(
		organizationColumn(
			'hostOrganizationId',
			'FK_settlement_event_host_organization'
		)
	)
	hostOrganizationId: string | null;

	@Property({ ...timestampColumn('processedAt'), nullable: true })
	processedAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

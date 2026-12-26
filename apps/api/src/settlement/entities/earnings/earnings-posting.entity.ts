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
import type { Hex } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';
import type { PlannedPostingItem } from '../../types/earnings.types';
import {
	amountColumn,
	createdAtColumn,
	hashColumn,
	integerColumn,
	jsonColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { CollectionRun } from '../collection/collection-run.entity';
import { SettlementTransaction } from '../settlement-transaction.entity';

@Entity({ tableName: 'earnings_posting' })
@Unique({
	name: 'UQ_earnings_posting_collection_ref',
	properties: ['collectionRef'],
})
@Index({
	name: 'IDX_earnings_posting_status',
	properties: ['status', 'createdAt'],
})
@Index({
	name: 'IDX_earnings_posting_transaction',
	properties: ['transactionId'],
})
@Check({
	name: 'CHK_earnings_posting_status',
	expression: `"status" in (${sqlValueList(EarningsPostingStatus)})`,
})
@Check({
	name: 'CHK_earnings_posting_amounts',
	expression: '"totalMicroUsd" > 0 and "itemCount" > 0',
})
@Check({
	name: 'CHK_earnings_posting_posted',
	expression: `("postedAt" is not null) = ("status" = '${EarningsPostingStatus.CONFIRMED}')`,
})
export class EarningsPosting {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(hashColumn('collectionRef'))
	collectionRef: Hex;

	@ManyToOne({
		entity: () => CollectionRun,
		mapToPk: true,
		joinColumn: 'collectionRunId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_posting_collection_run',
	})
	collectionRunId: string | null;

	@Property(amountColumn('totalMicroUsd'))
	totalMicroUsd: string;

	@Property(integerColumn('itemCount'))
	itemCount: number;

	@Property(jsonColumn('plan'))
	plan: PlannedPostingItem[];

	@ManyToOne({
		entity: () => SettlementTransaction,
		mapToPk: true,
		joinColumn: 'transactionId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_posting_transaction',
	})
	transactionId: string | null;

	@Property(varcharColumn('status'))
	status: EarningsPostingStatus;

	@Property({ ...timestampColumn('postedAt'), nullable: true })
	postedAt: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

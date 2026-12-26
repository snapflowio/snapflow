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
import { User } from '../../../user/entities/user.entity';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SanctionsCase } from './sanctions-case.entity';

@Entity({ tableName: 'blocked_property_batch' })
@Index({
	name: 'UQ_blocked_property_batch_open',
	expression:
		'create unique index "UQ_blocked_property_batch_open" on "blocked_property_batch" ("caseId", "kind") where "executedAt" is null',
})
@Index({
	name: 'UQ_blocked_property_batch_released',
	expression: `create unique index "UQ_blocked_property_batch_released" on "blocked_property_batch" ("caseId") where "kind" = '${BlockedPropertyBatchKind.RELEASE}' and "executedAt" is not null`,
})
@Unique({
	name: 'UQ_blocked_property_batch_transaction',
	properties: ['executedTxHash'],
})
@Check({
	name: 'CHK_blocked_property_batch_kind',
	expression: `"kind" in (${sqlValueList(BlockedPropertyBatchKind)})`,
})
@Check({
	name: 'CHK_blocked_property_batch_amounts',
	expression:
		'"earningsMicroUsd" >= 0 and "unpostedMicroUsd" >= 0 and "earningsMicroUsd" + "unpostedMicroUsd" > 0',
})
@Check({
	name: 'CHK_blocked_property_batch_executed',
	expression: '("executedAt" is null) = ("executedTxHash" is null)',
})
export class BlockedPropertyBatch {
	[OptionalProps]?: 'id' | 'builtAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => SanctionsCase,
		mapToPk: true,
		joinColumn: 'caseId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_blocked_property_batch_case',
	})
	caseId: string;

	@Property(varcharColumn('kind'))
	kind: BlockedPropertyBatchKind;

	@Property(amountColumn('earningsMicroUsd'))
	earningsMicroUsd: string;

	@Property(amountColumn('unpostedMicroUsd'))
	unpostedMicroUsd: string;

	@Property({ ...addressColumn('safeAddress') })
	safeAddress: Address;

	@Property({ ...addressColumn('recipientAddress'), nullable: true })
	recipientAddress: Address | null;

	@Property({ ...createdAtColumn, fieldName: 'builtAt' })
	builtAt: Date;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'builtByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_blocked_property_batch_built_by',
	})
	builtByUserId: string | null;

	@Property({ ...timestampColumn('executedAt'), nullable: true })
	executedAt: Date | null;

	@Property({ ...hashColumn('executedTxHash'), nullable: true })
	executedTxHash: Hash | null;
}

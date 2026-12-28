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
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { CollectionRunStatus } from '../../enums/collection/collection-run-status.enum';
import {
	amountColumn,
	integerColumn,
	jsonColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'collection_run' })
@Index({
	name: 'IDX_collection_run_status',
	properties: ['status', 'startedAt'],
})
@Check({
	name: 'CHK_collection_run_status',
	expression: `"status" in (${sqlValueList(CollectionRunStatus)})`,
})
@Check({
	name: 'CHK_collection_run_amounts',
	expression: '"claimedMicroUsd" >= 0 and "channelCount" >= 0',
})
export class CollectionRun {
	[OptionalProps]?: 'id' | 'startedAt' | 'transactionIds';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property({
		...timestampColumn('startedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	startedAt: Date;

	@Property({ ...timestampColumn('finishedAt'), nullable: true })
	finishedAt: Date | null;

	@Property(varcharColumn('status'))
	status: CollectionRunStatus;

	@Property(amountColumn('claimedMicroUsd'))
	claimedMicroUsd: string;

	@Property(integerColumn('channelCount'))
	channelCount: number;

	@Property({ ...jsonColumn('transactionIds'), defaultRaw: `'[]'` })
	transactionIds: string[] = [];
}

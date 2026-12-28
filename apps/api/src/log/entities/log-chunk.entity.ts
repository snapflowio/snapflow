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
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { LogStream } from '@snapflow/schemas/log/enums/log-stream.enum';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';

const sequenceColumn = (fieldName: string) =>
	({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName,
	}) as const;

@Entity({ tableName: 'log_chunk' })
@Unique({
	name: 'UQ_log_chunk_range',
	properties: ['sourceKind', 'sourceId', 'container', 'stream', 'seqFrom'],
})
@Index({
	name: 'IDX_log_chunk_source_seq',
	properties: ['sourceKind', 'sourceId', 'seqTo'],
})
@Index({ name: 'IDX_log_chunk_created_at', properties: ['createdAt'] })
@Index({ name: 'IDX_log_chunk_object_key', properties: ['objectKey'] })
@Check({
	name: 'CHK_log_chunk_source_kind',
	expression: `"sourceKind" in (${sqlValueList(LogSourceKind)})`,
})
@Check({
	name: 'CHK_log_chunk_stream',
	expression: `"stream" in (${sqlValueList(LogStream)})`,
})
@Check({
	name: 'CHK_log_chunk_range',
	expression:
		'"seqFrom" > 0 and "seqTo" >= "seqFrom" and "lastAt" >= "firstAt"',
})
export class LogChunk {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('sourceKind'))
	sourceKind: LogSourceKind;

	@Property(varcharColumn('sourceId'))
	sourceId: string;

	@Property(varcharColumn('container'))
	container: string;

	@Property(varcharColumn('stream'))
	stream: LogStream;

	@Property(sequenceColumn('seqFrom'))
	seqFrom: number;

	@Property(sequenceColumn('seqTo'))
	seqTo: number;

	@Property(timestampColumn('firstAt'))
	firstAt: Date;

	@Property(timestampColumn('lastAt'))
	lastAt: Date;

	@Property(textColumn('objectKey'))
	objectKey: string;

	@Property(integerColumn('bytes'))
	bytes: number;

	@Property(booleanColumn('compressed'))
	compressed: boolean;

	@Property(createdAtColumn)
	createdAt: Date;
}

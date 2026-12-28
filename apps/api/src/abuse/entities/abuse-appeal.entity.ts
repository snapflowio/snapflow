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
import {
	createdAtColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { User } from '../../user/entities/user.entity';
import { AbuseAppealDecision } from '../enums/abuse-appeal-decision.enum';
import { AbuseCase } from './abuse-case.entity';

@Entity({ tableName: 'abuse_appeal' })
@Index({
	name: 'IDX_abuse_appeal_case',
	properties: ['abuseCaseId', 'submittedAt'],
})
@Index({
	name: 'UQ_abuse_appeal_open_case',
	expression:
		'create unique index "UQ_abuse_appeal_open_case" on "abuse_appeal" ("abuseCaseId") where "decidedAt" is null',
})
@Index({
	name: 'IDX_abuse_appeal_submitted_by',
	properties: ['submittedBy'],
})
@Check({
	name: 'CHK_abuse_appeal_decision',
	expression: `"decision" is null or "decision" in (${sqlValueList(AbuseAppealDecision)})`,
})
export class AbuseAppeal {
	[OptionalProps]?:
		| 'id'
		| 'submittedAt'
		| 'decision'
		| 'decidedBy'
		| 'decidedAt'
		| 'decisionReason';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => AbuseCase,
		mapToPk: true,
		joinColumn: 'abuseCaseId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_abuse_appeal_case',
	})
	abuseCaseId: string;

	@Property(uuidColumn('organizationId'))
	organizationId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'submittedBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_abuse_appeal_submitted_by',
	})
	submittedBy: string | null;

	@Property(textColumn('text'))
	text: string;

	@Property({ ...createdAtColumn, fieldName: 'submittedAt' })
	submittedAt: Date;

	@Property({ ...varcharColumn('decision'), nullable: true })
	decision: AbuseAppealDecision | null = null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'decidedBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_abuse_appeal_decided_by',
	})
	decidedBy: string | null = null;

	@Property({ ...timestampColumn('decidedAt'), nullable: true })
	decidedAt: Date | null = null;

	@Property({ ...textColumn('decisionReason'), nullable: true })
	decisionReason: string | null = null;
}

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
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { User } from '../../../user/entities/user.entity';
import { SanctionsAppealDecision } from '../../enums/sanctions/sanctions-appeal-decision.enum';
import {
	createdAtColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SanctionsCase } from './sanctions-case.entity';

@Entity({ tableName: 'sanctions_appeal' })
@Index({ name: 'IDX_sanctions_appeal_case', properties: ['caseId'] })
@Check({
	name: 'CHK_sanctions_appeal_decision',
	expression: `("decision" is null or "decision" in (${sqlValueList(SanctionsAppealDecision)})) and ("decision" is null) = ("decidedAt" is null)`,
})
export class SanctionsAppeal {
	[OptionalProps]?: 'id' | 'submittedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => SanctionsCase,
		mapToPk: true,
		joinColumn: 'caseId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_appeal_case',
	})
	caseId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'submittedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_appeal_submitted_by',
	})
	submittedByUserId: string | null;

	@Property(textColumn('text'))
	text: string;

	@Property({ ...createdAtColumn, fieldName: 'submittedAt' })
	submittedAt: Date;

	@Property({ ...varcharColumn('decision'), nullable: true })
	decision: SanctionsAppealDecision | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'decidedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_appeal_decided_by',
	})
	decidedByUserId: string | null;

	@Property({ ...timestampColumn('decidedAt'), nullable: true })
	decidedAt: Date | null;
}

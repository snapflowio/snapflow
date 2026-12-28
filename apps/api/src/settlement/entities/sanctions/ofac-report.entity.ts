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
import { OfacReportKind } from '../../enums/sanctions/ofac-report-kind.enum';
import {
	createdAtColumn,
	jsonColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SanctionsCase } from './sanctions-case.entity';

@Entity({ tableName: 'ofac_report' })
@Index({
	name: 'IDX_ofac_report_due',
	expression:
		'create index "IDX_ofac_report_due" on "ofac_report" ("dueAt") where "filedAt" is null and "closedAt" is null',
})
@Index({ name: 'IDX_ofac_report_case', properties: ['caseId'] })
@Check({
	name: 'CHK_ofac_report_kind',
	expression: `"kind" in (${sqlValueList(OfacReportKind)})`,
})
@Check({
	name: 'CHK_ofac_report_filed',
	expression:
		'("filedAt" is null) = ("orsReference" is null) and ("closedAt" is null) = ("closedNote" is null) and ("filedAt" is null or "closedAt" is null) and ("filedAt" is null and "closedAt" is null) = ("recordsUntil" is null)',
})
export class OfacReport {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => SanctionsCase,
		mapToPk: true,
		joinColumn: 'caseId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_ofac_report_case',
	})
	caseId: string | null;

	@Property(varcharColumn('kind'))
	kind: OfacReportKind;

	@Property(timestampColumn('dueAt'))
	dueAt: Date;

	@Property({ ...timestampColumn('filedAt'), nullable: true })
	filedAt: Date | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'filedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_ofac_report_filed_by',
	})
	filedByUserId: string | null;

	@Property({ ...varcharColumn('orsReference'), nullable: true })
	orsReference: string | null;

	@Property({ ...timestampColumn('closedAt'), nullable: true })
	closedAt: Date | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'closedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_ofac_report_closed_by',
	})
	closedByUserId: string | null;

	@Property({ ...textColumn('closedNote'), nullable: true })
	closedNote: string | null;

	@Property(jsonColumn('payload'))
	payload: Record<string, unknown>;

	@Property({ ...timestampColumn('recordsUntil'), nullable: true })
	recordsUntil: Date | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

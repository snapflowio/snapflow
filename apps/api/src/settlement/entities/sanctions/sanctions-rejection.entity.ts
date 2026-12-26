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
import { SanctionsRejectionKind } from '../../enums/sanctions/sanctions-rejection-kind.enum';
import {
	amountColumn,
	createdAtColumn,
	textColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { OfacReport } from './ofac-report.entity';
import { SanctionsCase } from './sanctions-case.entity';

@Entity({ tableName: 'sanctions_rejection' })
@Index({ name: 'IDX_sanctions_rejection_case', properties: ['caseId'] })
@Index({
	name: 'IDX_sanctions_rejection_unreported',
	expression:
		'create index "IDX_sanctions_rejection_unreported" on "sanctions_rejection" ("rejectedAt") where "reportId" is null',
})
@Check({
	name: 'CHK_sanctions_rejection_kind',
	expression: `"kind" in (${sqlValueList(SanctionsRejectionKind)})`,
})
@Check({
	name: 'CHK_sanctions_rejection_value',
	expression: '"valueMicroUsd" >= 0',
})
export class SanctionsRejection {
	[OptionalProps]?: 'id' | 'rejectedAt';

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
		foreignKeyName: 'FK_sanctions_rejection_case',
	})
	caseId: string | null;

	@Property(varcharColumn('kind'))
	kind: SanctionsRejectionKind;

	@Property(varcharColumn('party'))
	party: string;

	@Property(textColumn('propertyDescription'))
	propertyDescription: string;

	@Property(amountColumn('valueMicroUsd'))
	valueMicroUsd: string;

	@Property(textColumn('legalAuthority'))
	legalAuthority: string;

	@Property({ ...createdAtColumn, fieldName: 'rejectedAt' })
	rejectedAt: Date;

	@ManyToOne({
		entity: () => OfacReport,
		mapToPk: true,
		joinColumn: 'reportId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_rejection_report',
	})
	reportId: string | null;
}

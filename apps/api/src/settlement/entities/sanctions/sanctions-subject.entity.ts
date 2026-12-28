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
import type { Address } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import type { SanctionsClearedMatch } from '../../types/sanctions.types';
import {
	addressColumn,
	createdAtColumn,
	jsonColumn,
	textArrayColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'sanctions_subject' })
@Index({
	name: 'UQ_sanctions_subject_reference',
	expression:
		'create unique index "UQ_sanctions_subject_reference" on "sanctions_subject" ("kind", "reference", "organizationId") nulls not distinct',
})
@Index({ name: 'IDX_sanctions_subject_address', properties: ['address'] })
@Index({
	name: 'IDX_sanctions_subject_organization',
	properties: ['organizationId'],
})
@Index({
	name: 'IDX_sanctions_subject_screened',
	properties: ['lastScreenedAt'],
})
@Check({
	name: 'CHK_sanctions_subject_kind',
	expression: `"kind" in (${sqlValueList(SanctionsSubjectKind)})`,
})
@Check({
	name: 'CHK_sanctions_subject_side',
	expression: `"side" in (${sqlValueList(SanctionsCaseSide)})`,
})
@Check({
	name: 'CHK_sanctions_subject_address_lowercase',
	expression: '"address" is null or "address" = lower("address")',
})
export class SanctionsSubject {
	[OptionalProps]?:
		| 'id'
		| 'lastScreenedAt'
		| 'clearedMatches'
		| 'dataVersionAt'
		| 'createdAt'
		| 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('kind'))
	kind: SanctionsSubjectKind;

	@Property(varcharColumn('reference'))
	reference: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctions_subject_organization',
	})
	organizationId: string | null;

	@Property(varcharColumn('side'))
	side: SanctionsCaseSide;

	@Property(textArrayColumn('names'))
	names: string[];

	@Property({ ...addressColumn('address'), nullable: true })
	address: Address | null;

	@Property(textArrayColumn('countries'))
	countries: string[];

	@Property({ ...timestampColumn('lastScreenedAt'), nullable: true })
	lastScreenedAt: Date | null = null;

	@Property({ ...jsonColumn('clearedMatches'), defaultRaw: `'[]'` })
	clearedMatches: SanctionsClearedMatch[] = [];

	@Property({ ...timestampColumn('dataVersionAt'), nullable: true })
	dataVersionAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

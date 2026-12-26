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
	Unique,
} from '@mikro-orm/decorators/legacy';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { SanctionedPartyKind } from '../../enums/sanctions/sanctioned-party-kind.enum';
import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import {
	createdAtColumn,
	jsonColumn,
	textArrayColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'sanctioned_party' })
@Unique({
	name: 'UQ_sanctioned_party_entry',
	properties: ['source', 'entryId'],
})
@Index({
	name: 'IDX_sanctioned_party_search',
	expression:
		'create index "IDX_sanctioned_party_search" on "sanctioned_party" using gin ("searchText" gin_trgm_ops)',
})
@Check({
	name: 'CHK_sanctioned_party_source',
	expression: `"source" in (${sqlValueList(SanctionsListSource)})`,
})
@Check({
	name: 'CHK_sanctioned_party_kind',
	expression: `"kind" in (${sqlValueList(SanctionedPartyKind)})`,
})
export class SanctionedParty {
	[OptionalProps]?: 'id' | 'listedAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('source'))
	source: SanctionsListSource;

	@Property(varcharColumn('entryId'))
	entryId: string;

	@Property(varcharColumn('kind'))
	kind: SanctionedPartyKind;

	@Property(textColumn('primaryName'))
	primaryName: string;

	@Property(textArrayColumn('names'))
	names: string[];

	@Property(textArrayColumn('nameKeys'))
	nameKeys: string[];

	@Property(textColumn('searchText'))
	searchText: string;

	@Property(jsonColumn('dobYears'))
	dobYears: number[];

	@Property(textArrayColumn('nationalities'))
	nationalities: string[];

	@Property(textArrayColumn('countries'))
	countries: string[];

	@Property(textArrayColumn('programs'))
	programs: string[];

	@Property(varcharColumn('contentHash'))
	contentHash: string;

	@Property({ ...createdAtColumn, fieldName: 'listedAt' })
	listedAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

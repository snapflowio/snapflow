/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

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
import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import {
	addressColumn,
	timestampColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { SanctionedParty } from './sanctioned-party.entity';

@Entity({ tableName: 'sanctioned_address' })
@Index({ name: 'IDX_sanctioned_address_party', properties: ['partyId'] })
@Check({
	name: 'CHK_sanctioned_address_lowercase',
	expression: '"address" = lower("address")',
})
@Check({
	name: 'CHK_sanctioned_address_source',
	expression: `"source" in (${sqlValueList(SanctionsListSource)})`,
})
export class SanctionedAddress {
	@PrimaryKey(addressColumn('address'))
	address: Address;

	@PrimaryKey(varcharColumn('source'))
	source: SanctionsListSource;

	@ManyToOne({
		entity: () => SanctionedParty,
		mapToPk: true,
		joinColumn: 'partyId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_sanctioned_address_party',
	})
	partyId: string | null;

	@Property(varcharColumn('entryId'))
	entryId: string;

	@Property(varcharColumn('currency'))
	currency: string;

	@Property(timestampColumn('listedAt'))
	listedAt: Date;
}

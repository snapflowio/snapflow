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
	Trigger,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import {
	integerColumn,
	jsonColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { amountColumn } from '../../settlement/utils/settlement-columns.util';
import {
	FILED_INFORMATION_RETURNS,
	type FiledInformationReturn,
} from '../constants/information-return.constants';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';
import type { TaxRecipientSnapshot } from '../types/tax-recipient.types';
import {
	HOST_TAX_FILING_CHAIN_GUARD_TRIGGER,
	HOST_TAX_FILING_IMMUTABLE_TRIGGER,
} from './host-tax-year.triggers';

@Trigger(HOST_TAX_FILING_IMMUTABLE_TRIGGER)
@Trigger(HOST_TAX_FILING_CHAIN_GUARD_TRIGGER)
@Entity({ tableName: 'host_tax_filing' })
@Unique({
	name: 'UQ_host_tax_filing_original',
	properties: ['organizationId', 'year'],
	where: '"correctsFilingId" IS NULL',
})
@Unique({
	name: 'UQ_host_tax_filing_corrects',
	properties: ['correctsFilingId'],
})
@Index({
	name: 'IDX_host_tax_filing_organization_year',
	properties: ['organizationId', 'year'],
})
@Check({
	name: 'CHK_host_tax_filing_information_return',
	expression: `"informationReturn" in (${sqlValueList(FILED_INFORMATION_RETURNS)})`,
})
@Check({
	name: 'CHK_host_tax_filing_amounts',
	expression: '"postedMicroUsd" >= 0 and "reducedMicroUsd" >= 0',
})
@Check({
	name: 'CHK_host_tax_filing_kind',
	expression: `"kind" in (${sqlValueList(TaxFilingKind)})`,
})
@Check({
	name: 'CHK_host_tax_filing_original',
	expression: `("kind" = '${TaxFilingKind.ORIGINAL}') = ("correctsFilingId" is null)`,
})
@Check({
	name: 'CHK_host_tax_filing_note',
	expression: `("kind" = '${TaxFilingKind.REFERENCE_AMENDMENT}') = ("note" is not null)`,
})
@Check({
	name: 'CHK_host_tax_filing_tin_fingerprint',
	expression:
		'("recipientTinCiphertext" is null) = ("recipientTinFingerprint" is null)',
})
@Check({
	name: 'CHK_host_tax_filing_corrects_other',
	expression: '"correctsFilingId" is null or "correctsFilingId" <> "id"',
})
export class HostTaxFiling {
	[OptionalProps]?: 'id' | 'recordedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_filing_organization',
	})
	organizationId: string;

	@Property(integerColumn('year'))
	year: number;

	@ManyToOne({
		entity: () => HostTaxFiling,
		mapToPk: true,
		joinColumn: 'correctsFilingId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'no action',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_filing_corrects',
	})
	correctsFilingId: string | null;

	@Property(varcharColumn('kind'))
	kind: TaxFilingKind;

	@Property(varcharColumn('informationReturn'))
	informationReturn: FiledInformationReturn;

	@Property(amountColumn('postedMicroUsd'))
	postedMicroUsd: string;

	@Property(amountColumn('reducedMicroUsd'))
	reducedMicroUsd: string;

	@Property(nullableColumn(jsonColumn('recipient')))
	recipient: TaxRecipientSnapshot | null;

	@Property(nullableColumn(textColumn('recipientTinCiphertext')))
	recipientTinCiphertext: string | null;

	@Property(nullableColumn(textColumn('recipientTinFingerprint')))
	recipientTinFingerprint: string | null;

	@Property({
		type: 'string',
		columnType: `varchar(${TAX_PROFILE_LIMITS.FILING_REFERENCE})`,
		fieldName: 'filingReference',
	})
	filingReference: string;

	@Property(timestampColumn('filedAt'))
	filedAt: Date;

	@Property(uuidColumn('recordedByUserId'))
	recordedByUserId: string;

	@Property(nullableColumn(textColumn('note')))
	note: string | null;

	@Property({ ...timestampColumn('recordedAt'), defaultRaw: 'now()' })
	recordedAt: Date;
}

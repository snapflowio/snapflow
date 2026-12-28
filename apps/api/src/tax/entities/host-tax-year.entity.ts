/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Trigger,
} from '@mikro-orm/decorators/legacy';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	jsonColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { amountColumn } from '../../settlement/utils/settlement-columns.util';
import { InformationReturn } from '../enums/information-return.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import type { TaxRecipientSnapshot } from '../types/tax-recipient.types';
import { HostTaxForm } from './host-tax-form.entity';
import { HOST_TAX_YEAR_FILED_GUARD_TRIGGER } from './host-tax-year.triggers';

const ZERO = '0';

const amount = (fieldName: string) =>
	({ ...amountColumn(fieldName), defaultRaw: ZERO }) as const;

const count = (fieldName: string) =>
	({ ...integerColumn(fieldName), defaultRaw: ZERO }) as const;

@Trigger(HOST_TAX_YEAR_FILED_GUARD_TRIGGER)
@Entity({ tableName: 'host_tax_year' })
@Index({
	name: 'IDX_host_tax_year_year',
	properties: ['year', 'reportable'],
})
@Index({
	name: 'IDX_host_tax_year_taxpayer',
	properties: ['year', 'recipientTinFingerprint'],
})
@Check({
	name: 'CHK_host_tax_year_information_return',
	expression: `"informationReturn" in (${sqlValueList(InformationReturn)})`,
})
@Check({
	name: 'CHK_host_tax_year_filing_status',
	expression: `"filingStatus" in (${sqlValueList(TaxFilingStatus)})`,
})
@Check({
	name: 'CHK_host_tax_year_amounts',
	expression:
		'"postedMicroUsd" >= 0 and "reducedMicroUsd" >= 0 and "withdrawnMicroUsd" >= 0 and "withdrawalCount" >= 0 and "carriedPostedMicroUsd" >= 0 and "carriedWithdrawnMicroUsd" >= 0 and "carriedWithdrawalCount" >= 0',
})
@Check({
	name: 'CHK_host_tax_year_filed_closed',
	expression: `"filingStatus" not in ('${TaxFilingStatus.FILED}', '${TaxFilingStatus.CORRECTED}') or ("closedAt" is not null and "reportable")`,
})
@Check({
	name: 'CHK_host_tax_year_tin_fingerprint',
	expression:
		'("recipientTinCiphertext" is null) = ("recipientTinFingerprint" is null)',
})
export class HostTaxYear {
	[PrimaryKeyProp]?: ['organizationId', 'year'];

	[OptionalProps]?:
		| 'postedMicroUsd'
		| 'reducedMicroUsd'
		| 'withdrawnMicroUsd'
		| 'withdrawalCount'
		| 'carriedPostedMicroUsd'
		| 'carriedWithdrawnMicroUsd'
		| 'carriedWithdrawalCount'
		| 'formRequestedAt'
		| 'postingHeldAt'
		| 'usPerson'
		| 'recipient'
		| 'recipientTinCiphertext'
		| 'recipientTinFingerprint'
		| 'recipientFormId'
		| 'reportable'
		| 'informationReturn'
		| 'filingStatus'
		| 'filingReference'
		| 'filedAt'
		| 'closedAt'
		| 'createdAt'
		| 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_year_organization',
	})
	organizationId: string;

	@PrimaryKey(integerColumn('year'))
	year: number;

	@Property(amount('postedMicroUsd'))
	postedMicroUsd: string = ZERO;

	@Property(amount('reducedMicroUsd'))
	reducedMicroUsd: string = ZERO;

	@Property(amount('withdrawnMicroUsd'))
	withdrawnMicroUsd: string = ZERO;

	@Property(count('withdrawalCount'))
	withdrawalCount = 0;

	@Property(amount('carriedPostedMicroUsd'))
	carriedPostedMicroUsd: string = ZERO;

	@Property(amount('carriedWithdrawnMicroUsd'))
	carriedWithdrawnMicroUsd: string = ZERO;

	@Property(count('carriedWithdrawalCount'))
	carriedWithdrawalCount = 0;

	@Property(nullableColumn(timestampColumn('formRequestedAt')))
	formRequestedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('postingHeldAt')))
	postingHeldAt: Date | null = null;

	@Property(nullableColumn(booleanColumn('usPerson')))
	usPerson: boolean | null = null;

	@Property(nullableColumn(jsonColumn('recipient')))
	recipient: TaxRecipientSnapshot | null = null;

	@Property(nullableColumn(textColumn('recipientTinCiphertext')))
	recipientTinCiphertext: string | null = null;

	@Property(nullableColumn(textColumn('recipientTinFingerprint')))
	recipientTinFingerprint: string | null = null;

	@ManyToOne({
		entity: () => HostTaxForm,
		mapToPk: true,
		joinColumn: 'recipientFormId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_year_recipient_form',
	})
	recipientFormId: string | null = null;

	@Property({ ...booleanColumn('reportable'), defaultRaw: 'false' })
	reportable = false;

	@Property({
		...varcharColumn('informationReturn'),
		defaultRaw: `'${InformationReturn.NONE}'`,
	})
	informationReturn: InformationReturn = InformationReturn.NONE;

	@Property({
		...varcharColumn('filingStatus'),
		defaultRaw: `'${TaxFilingStatus.NONE}'`,
	})
	filingStatus: TaxFilingStatus = TaxFilingStatus.NONE;

	@Property({
		type: 'string',
		columnType: `varchar(${TAX_PROFILE_LIMITS.FILING_REFERENCE})`,
		fieldName: 'filingReference',
		nullable: true,
	})
	filingReference: string | null = null;

	@Property(nullableColumn(timestampColumn('filedAt')))
	filedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('closedAt')))
	closedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

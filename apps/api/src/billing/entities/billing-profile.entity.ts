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
	ManyToOne,
	Property,
	Trigger,
} from '@mikro-orm/decorators/legacy';
import { BILLING_PROFILE_LIMITS } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import {
	createdAtColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { countryColumn, optionalTextColumn } from './billing-profile.columns';
import { BILLING_TAX_EVIDENCE_RECORD_TRIGGER } from './billing-tax-evidence.triggers';

@Entity({ tableName: 'billing_profile' })
@Trigger(BILLING_TAX_EVIDENCE_RECORD_TRIGGER)
@Check({
	name: 'CHK_billing_profile_customer_type',
	expression: `"customerType" in (${sqlValueList(CustomerType)})`,
})
@Check({
	name: 'CHK_billing_profile_business_name',
	expression: `"customerType" <> '${CustomerType.BUSINESS}' or "legalName" is not null`,
})
@Check({
	name: 'CHK_billing_profile_vat_id_confirmation',
	expression:
		'("vatIdValidatedAt" is null) = ("vatIdConfirmedAt" is null) and ("vatIdConfirmedAt" is null or ("vatIdCheckedAt" is not null and "vatIdCheckedAt" >= "vatIdConfirmedAt"))',
})
@Check({
	name: 'CHK_billing_profile_vat_id_check',
	expression: '"vatIdValidatedAt" is null or "vatIdRejectedAt" is null',
})
export class BillingProfile {
	[OptionalProps]?:
		| 'legalName'
		| 'addressLine1'
		| 'addressLine2'
		| 'city'
		| 'region'
		| 'postalCode'
		| 'taxIdCiphertext'
		| 'vatIdValidatedAt'
		| 'vatIdValidationName'
		| 'vatIdConfirmedAt'
		| 'vatIdCheckedAt'
		| 'vatIdRejectedAt'
		| 'ipCountryAtDeclaration'
		| 'ipRegionAtDeclaration'
		| 'createdAt'
		| 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_billing_profile_organization',
	})
	organizationId: string;

	@Property(varcharColumn('customerType'))
	customerType: CustomerType;

	@Property(optionalTextColumn('legalName', BILLING_PROFILE_LIMITS.LEGAL_NAME))
	legalName: string | null = null;

	@Property(
		optionalTextColumn('addressLine1', BILLING_PROFILE_LIMITS.ADDRESS_LINE)
	)
	addressLine1: string | null = null;

	@Property(
		optionalTextColumn('addressLine2', BILLING_PROFILE_LIMITS.ADDRESS_LINE)
	)
	addressLine2: string | null = null;

	@Property(optionalTextColumn('city', BILLING_PROFILE_LIMITS.CITY))
	city: string | null = null;

	@Property(optionalTextColumn('region', BILLING_PROFILE_LIMITS.REGION))
	region: string | null = null;

	@Property(
		optionalTextColumn('postalCode', BILLING_PROFILE_LIMITS.POSTAL_CODE)
	)
	postalCode: string | null = null;

	@Property(countryColumn('country'))
	country: string;

	@Property(nullableColumn(textColumn('taxIdCiphertext')))
	taxIdCiphertext: string | null = null;

	@Property(nullableColumn(timestampColumn('vatIdValidatedAt')))
	vatIdValidatedAt: Date | null = null;

	@Property(
		optionalTextColumn('vatIdValidationName', BILLING_PROFILE_LIMITS.LEGAL_NAME)
	)
	vatIdValidationName: string | null = null;

	@Property(nullableColumn(timestampColumn('vatIdConfirmedAt')))
	vatIdConfirmedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('vatIdCheckedAt')))
	vatIdCheckedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('vatIdRejectedAt')))
	vatIdRejectedAt: Date | null = null;

	@Property(countryColumn('declaredCountry'))
	declaredCountry: string;

	@Property({ ...countryColumn('ipCountryAtDeclaration'), nullable: true })
	ipCountryAtDeclaration: string | null = null;

	@Property(
		optionalTextColumn('ipRegionAtDeclaration', BILLING_PROFILE_LIMITS.REGION)
	)
	ipRegionAtDeclaration: string | null = null;

	@Property(timestampColumn('declaredAt'))
	declaredAt: Date;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Trigger,
} from '@mikro-orm/decorators/legacy';
import { BILLING_PROFILE_LIMITS } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import type { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import {
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';
import { countryColumn, optionalTextColumn } from './billing-profile.columns';
import {
	BILLING_TAX_EVIDENCE_INSERT_ONLY_TRIGGER,
	BILLING_TAX_EVIDENCE_TABLE,
} from './billing-tax-evidence.triggers';

const RECORDED_AT_COLUMN_TYPE = 'timestamptz(6)';

@Entity({ tableName: BILLING_TAX_EVIDENCE_TABLE })
@Trigger(BILLING_TAX_EVIDENCE_INSERT_ONLY_TRIGGER)
@Index({
	name: 'IDX_billing_tax_evidence_organization_recorded',
	expression: `create index "IDX_billing_tax_evidence_organization_recorded" on "${BILLING_TAX_EVIDENCE_TABLE}" ("organizationId", "recordedAt" desc)`,
})
export class BillingTaxEvidence {
	@PrimaryKey(uuidPrimaryKey)
	readonly id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_billing_tax_evidence_organization',
	})
	readonly organizationId: string;

	@Property(varcharColumn('customerType'))
	readonly customerType: CustomerType;

	@Property(countryColumn('country'))
	readonly country: string;

	@Property(countryColumn('declaredCountry'))
	readonly declaredCountry: string;

	@Property({ ...countryColumn('ipCountryAtDeclaration'), nullable: true })
	readonly ipCountryAtDeclaration: string | null;

	@Property(
		optionalTextColumn('ipRegionAtDeclaration', BILLING_PROFILE_LIMITS.REGION)
	)
	readonly ipRegionAtDeclaration: string | null;

	@Property(timestampColumn('declaredAt'))
	readonly declaredAt: Date;

	@Property(nullableColumn(textColumn('taxIdCiphertext')))
	readonly taxIdCiphertext: string | null;

	@Property(nullableColumn(timestampColumn('vatIdValidatedAt')))
	readonly vatIdValidatedAt: Date | null;

	@Property(nullableColumn(timestampColumn('vatIdConfirmedAt')))
	readonly vatIdConfirmedAt: Date | null;

	@Property(
		optionalTextColumn('vatIdValidationName', BILLING_PROFILE_LIMITS.LEGAL_NAME)
	)
	readonly vatIdValidationName: string | null;

	@Property(nullableColumn(timestampColumn('vatIdRejectedAt')))
	readonly vatIdRejectedAt: Date | null;

	@Property({
		...timestampColumn('recordedAt'),
		columnType: RECORDED_AT_COLUMN_TYPE,
	})
	readonly recordedAt: Date;
}

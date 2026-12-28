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
} from '@mikro-orm/decorators/legacy';
import { COUNTRY_CODE_LENGTH } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { TaxFormKind } from '@snapflow/schemas/marketplace/enums/tax-form-kind.enum';
import { TinType } from '@snapflow/schemas/marketplace/enums/tin-type.enum';
import {
	booleanColumn,
	createdAtColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import {
	HOST_TAX_FORM_IMMUTABLE_TRIGGER,
	TAX_FORM_INVALIDATED_COLUMN,
} from './host-tax-form.triggers';

const boundedText = (fieldName: string, maxLength: number) =>
	({
		type: 'string',
		columnType: `varchar(${maxLength})`,
		fieldName,
	}) as const;

const countryColumn = (fieldName: string) =>
	({
		type: 'string',
		columnType: `char(${COUNTRY_CODE_LENGTH})`,
		fieldName,
	}) as const;

@Trigger(HOST_TAX_FORM_IMMUTABLE_TRIGGER)
@Entity({ tableName: 'host_tax_form' })
@Index({
	name: 'IDX_host_tax_form_organization_signed',
	properties: ['organizationId', 'signedAt'],
})
@Index({
	name: 'IDX_host_tax_form_tin_fingerprint',
	properties: ['tinFingerprint'],
})
@Check({
	name: 'CHK_host_tax_form_form_kind',
	expression: `"formKind" in (${sqlValueList(TaxFormKind)})`,
})
@Check({
	name: 'CHK_host_tax_form_tin_type',
	expression: `"tinType" in (${sqlValueList(TinType)})`,
})
@Check({
	name: 'CHK_host_tax_form_tin',
	expression: `("tinCiphertext" is null) = ("tinLast4" is null) and ("tinCiphertext" is null) = ("tinFingerprint" is null)`,
})
export class HostTaxForm {
	[OptionalProps]?:
		| 'id'
		| 'businessName'
		| 'federalTaxClassification'
		| 'entityCountry'
		| 'citizenshipCountry'
		| 'addressLine2'
		| 'region'
		| 'postalCode'
		| 'tinCiphertext'
		| 'tinFingerprint'
		| 'tinLast4'
		| 'foreignTinNotRequired'
		| 'dateOfBirth'
		| 'signerCapacity'
		| 'signatureIp'
		| 'electronicDeliveryConsentAt'
		| 'expiresAt'
		| 'invalidatedAt'
		| 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_form_organization',
	})
	organizationId: string;

	@Property(varcharColumn('formKind'))
	formKind: TaxFormKind;

	@Property(booleanColumn('usPerson'))
	usPerson: boolean;

	@Property(boundedText('legalName', TAX_PROFILE_LIMITS.NAME))
	legalName: string;

	@Property(
		nullableColumn(boundedText('businessName', TAX_PROFILE_LIMITS.NAME))
	)
	businessName: string | null = null;

	@Property(
		nullableColumn(
			boundedText('federalTaxClassification', TAX_PROFILE_LIMITS.CLASSIFICATION)
		)
	)
	federalTaxClassification: string | null = null;

	@Property(nullableColumn(countryColumn('entityCountry')))
	entityCountry: string | null = null;

	@Property(nullableColumn(countryColumn('citizenshipCountry')))
	citizenshipCountry: string | null = null;

	@Property(boundedText('addressLine1', TAX_PROFILE_LIMITS.ADDRESS_LINE))
	addressLine1: string;

	@Property(
		nullableColumn(boundedText('addressLine2', TAX_PROFILE_LIMITS.ADDRESS_LINE))
	)
	addressLine2: string | null = null;

	@Property(boundedText('city', TAX_PROFILE_LIMITS.CITY))
	city: string;

	@Property(nullableColumn(boundedText('region', TAX_PROFILE_LIMITS.REGION)))
	region: string | null = null;

	@Property(
		nullableColumn(boundedText('postalCode', TAX_PROFILE_LIMITS.POSTAL_CODE))
	)
	postalCode: string | null = null;

	@Property(countryColumn('country'))
	country: string;

	@Property(varcharColumn('tinType'))
	tinType: TinType;

	@Property(nullableColumn(textColumn('tinCiphertext')))
	tinCiphertext: string | null = null;

	@Property(nullableColumn(textColumn('tinFingerprint')))
	tinFingerprint: string | null = null;

	@Property(
		nullableColumn(boundedText('tinLast4', TAX_PROFILE_LIMITS.TIN_LAST_DIGITS))
	)
	tinLast4: string | null = null;

	@Property({ ...booleanColumn('foreignTinNotRequired'), defaultRaw: 'false' })
	foreignTinNotRequired = false;

	@Property({
		type: 'string',
		columnType: 'date',
		fieldName: 'dateOfBirth',
		nullable: true,
	})
	dateOfBirth: string | null = null;

	@Property(boundedText('signerName', TAX_PROFILE_LIMITS.NAME))
	signerName: string;

	@Property(
		nullableColumn(
			boundedText('signerCapacity', TAX_PROFILE_LIMITS.SIGNER_CAPACITY)
		)
	)
	signerCapacity: string | null = null;

	@Property(timestampColumn('signedAt'))
	signedAt: Date;

	@Property(nullableColumn(textColumn('signatureIp')))
	signatureIp: string | null = null;

	@Property(varcharColumn('perjuryCertificationVersion'))
	perjuryCertificationVersion: string;

	@Property(nullableColumn(timestampColumn('electronicDeliveryConsentAt')))
	electronicDeliveryConsentAt: Date | null = null;

	@Property(varcharColumn('formRevision'))
	formRevision: string;

	@Property(nullableColumn(timestampColumn('expiresAt')))
	expiresAt: Date | null = null;

	@Property(nullableColumn(timestampColumn(TAX_FORM_INVALIDATED_COLUMN)))
	invalidatedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;
}

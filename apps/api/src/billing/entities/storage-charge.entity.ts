/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType, DecimalType, OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { COUNTRY_CODE_LENGTH } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { timestampColumn } from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import {
	BILLING_NUMERIC_PRECISION,
	BILLING_NUMERIC_SCALE,
} from '../constants/billing.constants';

@Entity({ tableName: 'storage_charge' })
@Unique({
	name: 'UQ_storage_charge_organization_hour',
	properties: ['organizationId', 'serviceHour'],
})
@Check({
	name: 'CHK_storage_charge_amounts',
	expression:
		'"storedBytes" >= 0 and "amountMicroUsd" >= 0 and "owedMicroUsd" >= 0 and ("amountMicroUsd" = 0 or "owedMicroUsd" = 0)',
})
@Check({
	name: 'CHK_storage_charge_tax',
	expression:
		'("taxCountry" is null) = ("taxRateBasisPoints" is null) and "taxRateBasisPoints" >= 0',
})
@Check({
	name: 'CHK_storage_charge_customer',
	expression: `("customerType" is null) = ("customerCountry" is null) and "customerType" in (${sqlValueList(CustomerType)})`,
})
@Index({
	name: 'IDX_storage_charge_tax_country',
	expression:
		'create index "IDX_storage_charge_tax_country" on "storage_charge" ("taxCountry", "serviceHour") where "taxCountry" is not null',
})
export class StorageCharge {
	[OptionalProps]?: 'id' | 'owedMicroUsd' | 'createdAt';

	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_storage_charge_organization',
	})
	organizationId: string;

	@Property(timestampColumn('serviceHour'))
	serviceHour: Date;

	@Property({
		type: BigIntType,
		columnType: 'bigint',
		runtimeType: 'string',
		fieldName: 'storedBytes',
	})
	storedBytes: string;

	@Property({
		type: DecimalType,
		columnType: `numeric(${BILLING_NUMERIC_PRECISION.MONEY},${BILLING_NUMERIC_SCALE.MONEY})`,
		runtimeType: 'string',
		fieldName: 'amountMicroUsd',
	})
	amountMicroUsd: string;

	@Property({
		type: DecimalType,
		columnType: `numeric(${BILLING_NUMERIC_PRECISION.MONEY},${BILLING_NUMERIC_SCALE.MONEY})`,
		runtimeType: 'string',
		fieldName: 'owedMicroUsd',
		default: '0',
	})
	owedMicroUsd: string;

	@Property({
		type: 'string',
		columnType: `char(${COUNTRY_CODE_LENGTH})`,
		fieldName: 'taxCountry',
		nullable: true,
	})
	taxCountry: string | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'taxRateBasisPoints',
		nullable: true,
	})
	taxRateBasisPoints: number | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'customerType',
		nullable: true,
	})
	customerType: CustomerType | null;

	@Property({
		type: 'string',
		columnType: `char(${COUNTRY_CODE_LENGTH})`,
		fieldName: 'customerCountry',
		nullable: true,
	})
	customerCountry: string | null;

	@Property({
		...timestampColumn('createdAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DecimalType } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { COUNTRY_CODE_LENGTH } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { computedRevisionColumn } from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { Organization } from '../../organization/entities/organization.entity';
import {
	BILLING_COLUMN_LENGTH,
	BILLING_NUMERIC_PRECISION,
	BILLING_NUMERIC_SCALE,
	BillingBeneficiaryKind,
	type BillingBeneficiaryKind as BillingBeneficiaryKindValue,
	BillingEvidenceStatus,
	type BillingEvidenceStatus as BillingEvidenceStatusValue,
	BillingLineSourceType,
} from '../constants/billing.constants';
import type { BillingLineQuantities } from '../schemas/billing-line-quantities.schema';
import type { BillingLineConsumedQuantities } from '../types/billing-line.types';

const billingBeneficiaryKinds = sqlValueList(BillingBeneficiaryKind);

@Entity({ tableName: 'billing_line_item' })
@Index({
	name: 'IDX_billing_line_source',
	expression:
		'create unique index "IDX_billing_line_source" on "billing_line_item" ("sourceType", "sourceId")',
})
@Index({
	name: 'IDX_billing_line_customer',
	properties: ['customerOrganizationId', 'periodEnd'],
})
@Index({
	name: 'IDX_billing_line_beneficiary',
	properties: ['beneficiaryKind', 'beneficiaryReference', 'periodEnd'],
})
@Index({
	name: 'IDX_billing_line_placement',
	properties: ['placementId', 'placementPriceId', 'evidenceStatus'],
})
@Index({
	name: 'IDX_billing_line_eligibility',
	properties: ['evidenceStatus', 'periodEnd'],
})
@Index({
	name: 'IDX_billing_line_machine_pending',
	expression: `create index "IDX_billing_line_machine_pending" on "billing_line_item" ("machineId") where "evidenceStatus" = '${BillingEvidenceStatus.PENDING}'`,
})
@Index({
	name: 'IDX_billing_line_machine_attestation',
	expression: `create index "IDX_billing_line_machine_attestation" on "billing_line_item" ("machineId", "reconciledAt") where "evidenceStatus" = '${BillingEvidenceStatus.CORROBORATED}' and "sourceType" = '${BillingLineSourceType.WORKLOAD_USAGE_PERIOD}'`,
})
@Index({
	name: 'IDX_billing_line_host_state',
	properties: ['hostOrganizationId', 'evidenceStatus'],
})
@Check({
	name: 'CHK_billing_line_source',
	expression: `"quantities" is not null and num_nonnulls("workloadId", "placementId", "assignmentGeneration", "placementPriceId") = case "sourceType" when '${BillingLineSourceType.VOLUME_USAGE_PERIOD}' then 0 else 4 end`,
})
@Check({
	name: 'CHK_billing_line_window',
	expression: '"periodEnd" >= "periodStart"',
})
@Check({
	name: 'CHK_billing_line_amount',
	expression: '"amountMicroUsd" >= 0',
})
@Check({
	name: 'CHK_billing_line_split',
	expression:
		'"supplyCostMicroUsd" >= 0 and "supplyCostMicroUsd" <= "amountMicroUsd"',
})
@Check({
	name: 'CHK_billing_line_tax',
	expression:
		'("taxCountry" is null) = ("taxRateBasisPoints" is null) and "taxRateBasisPoints" >= 0',
})
@Index({
	name: 'IDX_billing_line_tax_country',
	expression:
		'create index "IDX_billing_line_tax_country" on "billing_line_item" ("taxCountry", "periodEnd") where "taxCountry" is not null',
})
@Check({
	name: 'CHK_billing_line_customer',
	expression: `("customerType" is null) = ("customerCountry" is null) and "customerType" in (${sqlValueList(CustomerType)})`,
})
@Check({
	name: 'CHK_billing_line_beneficiary_kind',
	expression: `"beneficiaryKind" in (${billingBeneficiaryKinds})`,
})
export class BillingLineItem {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'sourceType',
	})
	sourceType: string;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'sourceId',
	})
	sourceId: string;

	@Property(computedRevisionColumn)
	computedRevision: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_billing_line_item_customer_organization',
	})
	customerOrganizationId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'beneficiaryKind',
	})
	beneficiaryKind: BillingBeneficiaryKindValue;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'beneficiaryReference',
	})
	beneficiaryReference: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_billing_line_item_host_organization',
	})
	hostOrganizationId: string | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'workloadId',
		nullable: true,
	})
	workloadId: string | null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'placementId',
		nullable: true,
	})
	placementId: string | null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'machineId',
	})
	machineId: string;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'assignmentGeneration',
		nullable: true,
	})
	assignmentGeneration: number | null;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'resourceSku',
	})
	resourceSku: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'periodStart',
	})
	periodStart: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'periodEnd',
	})
	periodEnd: Date;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'consumedQuantities',
	})
	consumedQuantities: BillingLineConsumedQuantities;

	@ManyToOne({
		entity: () => PlacementPrice,
		mapToPk: true,
		joinColumn: 'placementPriceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_billing_line_item_price',
	})
	placementPriceId: string | null;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'quantities',
		nullable: true,
	})
	quantities: BillingLineQuantities | null;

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
		fieldName: 'supplyCostMicroUsd',
	})
	supplyCostMicroUsd: string;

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
		type: 'string',
		columnType: 'varchar',
		fieldName: 'evidenceStatus',
	})
	evidenceStatus: BillingEvidenceStatusValue;

	@Property({
		type: 'string',
		columnType: `varchar(${BILLING_COLUMN_LENGTH.EVIDENCE_DIGEST})`,
		fieldName: 'contentDigest',
	})
	contentDigest: string;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'reconciliationReason',
		nullable: true,
	})
	reconciliationReason: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'reconciledAt',
		nullable: true,
	})
	reconciledAt: Date | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
	})
	createdAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DecimalType, OptionalProps } from '@mikro-orm/core';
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
import {
	createdAtColumn,
	textColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { User } from '../../user/entities/user.entity';
import {
	BILLING_NUMERIC_PRECISION,
	BILLING_NUMERIC_SCALE,
} from '../constants/billing.constants';
import { CONSUMPTION_TAX_QUARTER_SQL_PATTERN } from '../constants/consumption-tax-report.constants';
import { consumptionTaxRecordInsertOnlyTrigger } from './consumption-tax.triggers';

@Entity({ tableName: 'consumption_tax_remittance' })
@Trigger(consumptionTaxRecordInsertOnlyTrigger('recordedByUserId'))
@Index({
	name: 'IDX_consumption_tax_remittance_quarter',
	properties: ['quarter', 'createdAt'],
})
@Unique({
	name: 'UQ_consumption_tax_remittance_reversal',
	properties: ['reversesRemittanceId'],
})
@Check({
	name: 'CHK_consumption_tax_remittance_quarter',
	expression: `"quarter" ~ '${CONSUMPTION_TAX_QUARTER_SQL_PATTERN}'`,
})
@Check({
	name: 'CHK_consumption_tax_remittance_amount',
	expression: '"amountMicroUsd" > 0',
})
export class ConsumptionTaxRemittance {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('quarter'))
	quarter: string;

	@Property({
		type: new DecimalType('string'),
		columnType: `numeric(${BILLING_NUMERIC_PRECISION.MONEY},${BILLING_NUMERIC_SCALE.MONEY})`,
		fieldName: 'amountMicroUsd',
	})
	amountMicroUsd: string;

	@Property(varcharColumn('paymentReference'))
	paymentReference: string;

	@Property({ ...textColumn('note'), nullable: true })
	note: string | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'recordedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_consumption_tax_remittance_recorded_by',
	})
	recordedByUserId: string | null;

	@ManyToOne({
		entity: () => ConsumptionTaxRemittance,
		mapToPk: true,
		joinColumn: 'reversesRemittanceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_consumption_tax_remittance_reverses',
	})
	reversesRemittanceId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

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
	ManyToOne,
	PrimaryKey,
	Property,
	Trigger,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	jsonColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { User } from '../../user/entities/user.entity';
import {
	BILLING_NUMERIC_PRECISION,
	BILLING_NUMERIC_SCALE,
} from '../constants/billing.constants';
import { CONSUMPTION_TAX_QUARTER_SQL_PATTERN } from '../constants/consumption-tax-report.constants';
import type { ConsumptionTaxReturnFigures } from '../dto/consumption-tax-report.dto';
import { consumptionTaxRecordInsertOnlyTrigger } from './consumption-tax.triggers';

@Entity({ tableName: 'consumption_tax_filing' })
@Trigger(consumptionTaxRecordInsertOnlyTrigger('filedByUserId'))
@Unique({ name: 'UQ_consumption_tax_filing_quarter', properties: ['quarter'] })
@Check({
	name: 'CHK_consumption_tax_filing_quarter',
	expression: `"quarter" ~ '${CONSUMPTION_TAX_QUARTER_SQL_PATTERN}'`,
})
export class ConsumptionTaxFiling {
	[OptionalProps]?: 'id' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('quarter'))
	quarter: string;

	@Property(jsonColumn('figures'))
	figures: ConsumptionTaxReturnFigures;

	@Property({
		type: new DecimalType('string'),
		columnType: `numeric(${BILLING_NUMERIC_PRECISION.MONEY},${BILLING_NUMERIC_SCALE.MONEY})`,
		fieldName: 'taxMicroUsd',
	})
	taxMicroUsd: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'filedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_consumption_tax_filing_filed_by',
	})
	filedByUserId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

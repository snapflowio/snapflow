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
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { Address, Hex } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	jsonColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { CustomerRefund } from '../refunds/customer-refund.entity';
import { SanctionsCase } from '../sanctions/sanctions-case.entity';
import { SettlementTransaction } from '../settlement-transaction.entity';

@Entity({ tableName: 'earnings_reduction' })
@Unique({
	name: 'UQ_earnings_reduction_ref',
	properties: ['ref', 'hostAddress'],
})
@Index({
	name: 'IDX_earnings_reduction_host',
	properties: ['hostOrganizationId', 'createdAt'],
})
@Index({
	name: 'IDX_earnings_reduction_refund',
	properties: ['customerRefundId'],
})
@Index({
	name: 'IDX_earnings_reduction_transaction',
	properties: ['transactionId'],
})
@Index({
	name: 'IDX_earnings_reduction_sanctions_case',
	properties: ['sanctionsCaseId'],
})
@Check({
	name: 'CHK_earnings_reduction_reason',
	expression: `"reason" in (${sqlValueList(EarningsReductionReason)})`,
})
@Index({
	name: 'IDX_earnings_reduction_open',
	expression:
		'create index "IDX_earnings_reduction_open" on "earnings_reduction" ("createdAt", "id") where "settledAt" is null',
})
@Check({
	name: 'CHK_earnings_reduction_amount',
	expression: '"amountMicroUsd" > 0',
})
@Check({
	name: 'CHK_earnings_reduction_settled',
	expression:
		'("settledAt" is null) = ("reducedMicroUsd" is null) and ("reducedMicroUsd" is null or ("reducedMicroUsd" >= 0 and "reducedMicroUsd" <= "amountMicroUsd"))',
})
export class EarningsReduction {
	[OptionalProps]?: 'id' | 'createdAt' | 'chargeIds';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_reduction_host_organization',
	})
	hostOrganizationId: string;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property({ ...amountColumn('reducedMicroUsd'), nullable: true })
	reducedMicroUsd: string | null;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(varcharColumn('reason'))
	reason: EarningsReductionReason;

	@Property(hashColumn('ref'))
	ref: Hex;

	@Property({ ...jsonColumn('chargeIds'), defaultRaw: `'[]'` })
	chargeIds: string[] = [];

	@ManyToOne({
		entity: () => CustomerRefund,
		mapToPk: true,
		joinColumn: 'customerRefundId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_reduction_customer_refund',
	})
	customerRefundId: string | null;

	@ManyToOne({
		entity: () => SanctionsCase,
		mapToPk: true,
		joinColumn: 'sanctionsCaseId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_reduction_sanctions_case',
	})
	sanctionsCaseId: string | null;

	@ManyToOne({
		entity: () => SettlementTransaction,
		mapToPk: true,
		joinColumn: 'transactionId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_reduction_transaction',
	})
	transactionId: string | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_earnings_reduction_created_by',
	})
	createdByUserId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;
}

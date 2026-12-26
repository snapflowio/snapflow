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
} from '@mikro-orm/decorators/legacy';
import type { Hash } from 'viem';
import type { ConsumptionTaxAmount } from '../../../billing/types/consumption-tax.types';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import type { SafeTransactionBatch } from '../../dto/safe/safe-transaction-batch.dto';
import { CustomerRefundReason } from '../../enums/refunds/customer-refund-reason.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import {
	amountColumn,
	createdAtColumn,
	hashColumn,
	jsonColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'customer_refund' })
@Index({
	name: 'IDX_customer_refund_customer',
	properties: ['customerOrganizationId', 'createdAt'],
})
@Index({
	name: 'IDX_customer_refund_awaiting',
	expression: `create index "IDX_customer_refund_awaiting" on "customer_refund" ("createdAt") where "status" = '${CustomerRefundStatus.AWAITING_TREASURY}'`,
})
@Check({
	name: 'CHK_customer_refund_reason',
	expression: `"reason" in (${sqlValueList(CustomerRefundReason)})`,
})
@Check({
	name: 'CHK_customer_refund_remedy',
	expression: `"remedy" in (${sqlValueList(CustomerRefundRemedy)})`,
})
@Check({
	name: 'CHK_customer_refund_status',
	expression: `"status" in (${sqlValueList(CustomerRefundStatus)})`,
})
@Check({
	name: 'CHK_customer_refund_amounts',
	expression:
		'"amountMicroUsd" > 0 and "hostReductionMicroUsd" >= 0 and "marginMicroUsd" >= 0 and "hostReductionMicroUsd" + "marginMicroUsd" = "amountMicroUsd" and "unbilledMicroUsd" >= 0 and "unbilledMicroUsd" <= "amountMicroUsd"',
})
@Check({
	name: 'CHK_customer_refund_paid',
	expression: `("paidAt" is not null) = ("status" = '${CustomerRefundStatus.PAID}')`,
})
export class CustomerRefund {
	[OptionalProps]?: 'id' | 'createdAt' | 'chargeIds' | 'consumptionTaxes';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_customer_refund_customer_organization',
	})
	customerOrganizationId: string;

	@Property({ ...jsonColumn('chargeIds'), defaultRaw: `'[]'` })
	chargeIds: string[] = [];

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(varcharColumn('reason'))
	reason: CustomerRefundReason;

	@Property(varcharColumn('remedy'))
	remedy: CustomerRefundRemedy;

	@Property(amountColumn('hostReductionMicroUsd'))
	hostReductionMicroUsd: string;

	@Property(amountColumn('marginMicroUsd'))
	marginMicroUsd: string;

	@Property(amountColumn('unbilledMicroUsd'))
	unbilledMicroUsd: string;

	@Property({ ...jsonColumn('consumptionTaxes'), defaultRaw: `'[]'` })
	consumptionTaxes: ConsumptionTaxAmount[] = [];

	@Property(varcharColumn('status'))
	status: CustomerRefundStatus;

	@Property({ ...jsonColumn('safeTransactionJson'), nullable: true })
	safeTransactionJson: SafeTransactionBatch | null;

	@Property({ ...hashColumn('treasuryTxHash'), nullable: true })
	treasuryTxHash: Hash | null;

	@Property({ ...textColumn('note'), nullable: true })
	note: string | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'requestedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_customer_refund_requested_by',
	})
	requestedByUserId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property({ ...timestampColumn('paidAt'), nullable: true })
	paidAt: Date | null;
}

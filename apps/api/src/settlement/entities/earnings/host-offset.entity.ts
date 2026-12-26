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
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import {
	amountColumn,
	createdAtColumn,
	jsonColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { CustomerRefund } from '../refunds/customer-refund.entity';
import { SanctionsCase } from '../sanctions/sanctions-case.entity';
import { EarningsReduction } from './earnings-reduction.entity';

@Entity({ tableName: 'host_offset' })
@Index({
	name: 'IDX_host_offset_open',
	expression:
		'create index "IDX_host_offset_open" on "host_offset" ("hostOrganizationId", "createdAt", "id") where "remainingMicroUsd" > 0',
})
@Index({
	name: 'IDX_host_offset_host',
	properties: ['hostOrganizationId', 'createdAt'],
})
@Index({
	name: 'IDX_host_offset_refund',
	properties: ['customerRefundId'],
})
@Check({
	name: 'CHK_host_offset_amounts',
	expression:
		'"amountMicroUsd" > 0 and "remainingMicroUsd" >= 0 and "remainingMicroUsd" <= "amountMicroUsd"',
})
@Check({
	name: 'CHK_host_offset_reason',
	expression: `"reason" in (${sqlValueList(EarningsReductionReason)})`,
})
@Check({
	name: 'CHK_host_offset_window',
	expression: '"expiresAt" > "createdAt"',
})
export class HostOffset {
	[OptionalProps]?: 'id' | 'createdAt' | 'chargeIds';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'hostOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_offset_host_organization',
	})
	hostOrganizationId: string;

	@Property(amountColumn('amountMicroUsd'))
	amountMicroUsd: string;

	@Property(amountColumn('remainingMicroUsd'))
	remainingMicroUsd: string;

	@Property(varcharColumn('reason'))
	reason: EarningsReductionReason;

	@ManyToOne({
		entity: () => EarningsReduction,
		mapToPk: true,
		joinColumn: 'earningsReductionId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_offset_earnings_reduction',
	})
	earningsReductionId: string | null;

	@ManyToOne({
		entity: () => CustomerRefund,
		mapToPk: true,
		joinColumn: 'customerRefundId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_offset_customer_refund',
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
		foreignKeyName: 'FK_host_offset_sanctions_case',
	})
	sanctionsCaseId: string | null;

	@Property({ ...jsonColumn('chargeIds'), defaultRaw: `'[]'` })
	chargeIds: string[] = [];

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_offset_created_by',
	})
	createdByUserId: string | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(timestampColumn('expiresAt'))
	expiresAt: Date;
}

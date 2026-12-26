/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { Address, Hash } from 'viem';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { User } from '../../../user/entities/user.entity';
import { AutoTopUpFailure } from '../../enums/auto-top-up/auto-top-up-failure.enum';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	timestampColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'auto_top_up' })
@Check({
	name: 'CHK_auto_top_up_failure',
	expression: `"failure" in (${sqlValueList(AutoTopUpFailure)})`,
})
@Check({
	name: 'CHK_auto_top_up_threshold',
	expression: '"thresholdMicroUsd" is null or "thresholdMicroUsd" > 0',
})
export class AutoTopUp {
	[PrimaryKeyProp]?: ['organizationId', 'payerAddress'];

	[OptionalProps]?:
		| 'enabledByUserId'
		| 'thresholdMicroUsd'
		| 'pausedAt'
		| 'lastAttemptAt'
		| 'lastTransactionHash'
		| 'lastFailedAt'
		| 'failure'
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
		foreignKeyName: 'FK_auto_top_up_organization',
	})
	organizationId: string;

	@PrimaryKey(addressColumn('payerAddress'))
	payerAddress: Address;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'enabledByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_auto_top_up_enabled_by_user',
	})
	enabledByUserId: string | null = null;

	@Property({ ...amountColumn('thresholdMicroUsd'), nullable: true })
	thresholdMicroUsd: string | null = null;

	@Property({ ...timestampColumn('pausedAt'), nullable: true })
	pausedAt: Date | null = null;

	@Property({ ...timestampColumn('lastAttemptAt'), nullable: true })
	lastAttemptAt: Date | null = null;

	@Property({ ...hashColumn('lastTransactionHash'), nullable: true })
	lastTransactionHash: Hash | null = null;

	@Property({ ...timestampColumn('lastFailedAt'), nullable: true })
	lastFailedAt: Date | null = null;

	@Property({ ...varcharColumn('failure'), nullable: true })
	failure: AutoTopUpFailure | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import {
	nullableColumn,
	timestampColumn,
	uuidColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import {
	addressColumn,
	amountColumn,
} from '../../settlement/utils/settlement-columns.util';

@Entity({ tableName: 'account_closure' })
@Check({
	name: 'CHK_account_closure_reason',
	expression:
		'"contractEndedAt" is not null or "scheduledAt" is not null or "deletingAt" is not null',
})
@Check({
	name: 'CHK_account_closure_contract_ended',
	expression: '("contractEndedAt" is null) = ("exportUntil" is null)',
})
@Check({
	name: 'CHK_account_closure_scheduled',
	expression:
		'("scheduledAt" is null) = ("destinationAddress" is null) and ("scheduledAt" is null) = ("expiresAt" is null)',
})
@Check({
	name: 'CHK_account_closure_deleting',
	expression:
		'("deletingAt" is null) = ("deletionAttemptId" is null) and ("deletingAt" is not null or ("email" is null and "forfeitMicroUsd" is null))',
})
@Check({
	name: 'CHK_account_closure_forfeit',
	expression:
		'("forfeitMicroUsd" is null) = ("forfeitAcceptedAt" is null) and ("forfeitMicroUsd" is null or "forfeitMicroUsd" > 0)',
})
export class AccountClosure {
	@PrimaryKey(uuidColumn('userId'))
	userId: string;

	@Property(nullableColumn(timestampColumn('contractEndedAt')))
	contractEndedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('exportUntil')))
	exportUntil: Date | null = null;

	@Property(nullableColumn(timestampColumn('scheduledAt')))
	scheduledAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('expiresAt')))
	expiresAt: Date | null = null;

	@Property(nullableColumn(addressColumn('destinationAddress')))
	destinationAddress: Address | null = null;

	@Property(nullableColumn(timestampColumn('deletingAt')))
	deletingAt: Date | null = null;

	@Property(nullableColumn(uuidColumn('deletionAttemptId')))
	deletionAttemptId: string | null = null;

	@Property(nullableColumn(varcharColumn('email')))
	email: string | null = null;

	@Property(nullableColumn(amountColumn('forfeitMicroUsd')))
	forfeitMicroUsd: string | null = null;

	@Property(nullableColumn(timestampColumn('forfeitAcceptedAt')))
	forfeitAcceptedAt: Date | null = null;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Entity,
	Index,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import type { Address } from 'viem';
import {
	addressColumn,
	amountColumn,
	integerColumn,
	timestampColumn,
	uuidColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'payment_history_claim_attempt', readonly: true })
@Index({
	name: 'IDX_payment_history_claim_attempt_channel',
	properties: ['paymentChannelId', 'createdAt'],
})
export class PaymentHistoryClaimAttempt {
	@PrimaryKey(uuidColumn('id'))
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(uuidColumn('transactionId'))
	transactionId: string;

	@Property(uuidColumn('paymentChannelId'))
	paymentChannelId: string;

	@Property(uuidColumn('voucherId'))
	voucherId: string;

	@Property(integerColumn('itemIndex'))
	itemIndex: number;

	@Property(amountColumn('maxAmountMicroUsd'))
	maxAmountMicroUsd: string;

	@Property({ ...amountColumn('paidMicroUsd'), nullable: true })
	paidMicroUsd: string | null;

	@Property({ ...varcharColumn('failure'), nullable: true })
	failure: string | null;

	@Property(timestampColumn('createdAt'))
	createdAt: Date;
}

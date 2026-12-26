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
import type { Address, Hash, Hex } from 'viem';
import {
	addressColumn,
	amountColumn,
	hashColumn,
	integerColumn,
	jsonColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'payment_history_host_settlement', readonly: true })
@Index({
	name: 'IDX_payment_history_host_settlement_machine',
	properties: ['machineId', 'createdAt'],
})
@Index({
	name: 'IDX_payment_history_host_settlement_host',
	properties: ['hostAddress', 'createdAt'],
})
export class PaymentHistoryHostSettlement {
	@PrimaryKey(uuidColumn('id'))
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(uuidColumn('machineId'))
	machineId: string;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@Property(addressColumn('payoutAddress'))
	payoutAddress: Address;

	@Property(amountColumn('relayFeeMicroUsd'))
	relayFeeMicroUsd: string;

	@Property(amountColumn('nonce'))
	nonce: string;

	@Property(timestampColumn('deadline'))
	deadline: Date;

	@Property(textColumn('signature'))
	signature: Hex;

	@Property(jsonColumn('items'))
	items: unknown[];

	@Property(varcharColumn('status'))
	status: string;

	@Property({ ...hashColumn('transactionHash'), nullable: true })
	transactionHash: Hash | null;

	@Property({ ...textColumn('error'), nullable: true })
	error: string | null;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(timestampColumn('createdAt'))
	createdAt: Date;

	@Property(timestampColumn('updatedAt'))
	updatedAt: Date;
}

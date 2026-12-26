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

@Entity({ tableName: 'payment_history_fee_sweep', readonly: true })
@Index({
	name: 'IDX_payment_history_fee_sweep_sent',
	properties: ['chainId', 'sentAt'],
})
export class PaymentHistoryFeeSweep {
	@PrimaryKey(uuidColumn('id'))
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(varcharColumn('kind'))
	kind: string;

	@Property(hashColumn('transactionHash'))
	transactionHash: Hash;

	@Property(addressColumn('relayerAddress'))
	relayerAddress: Address;

	@Property(integerColumn('nonce'))
	nonce: number;

	@Property(textColumn('signedTransaction'))
	signedTransaction: Hex;

	@Property(amountColumn('initialMaxFeePerGas'))
	initialMaxFeePerGas: string;

	@Property(jsonColumn('replacedTransactionHashes'))
	replacedTransactionHashes: Hash[];

	@Property(timestampColumn('signedAt'))
	signedAt: Date;

	@Property(varcharColumn('status'))
	status: string;

	@Property({ ...uuidColumn('walletTransactionId'), nullable: true })
	walletTransactionId: string | null;

	@Property({ ...uuidColumn('hostSettlementId'), nullable: true })
	hostSettlementId: string | null;

	@Property({ ...addressColumn('hostAddress'), nullable: true })
	hostAddress: Address | null;

	@Property({ ...textColumn('error'), nullable: true })
	error: string | null;

	@Property(timestampColumn('sentAt'))
	sentAt: Date;

	@Property({ ...timestampColumn('settledAt'), nullable: true })
	settledAt: Date | null;

	@Property(timestampColumn('createdAt'))
	createdAt: Date;
}

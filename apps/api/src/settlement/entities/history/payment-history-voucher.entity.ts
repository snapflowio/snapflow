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
import type { Address, Hex } from 'viem';
import {
	addressColumn,
	amountColumn,
	hashColumn,
	integerColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'payment_history_voucher', readonly: true })
@Index({
	name: 'IDX_payment_history_voucher_channel',
	properties: ['paymentChannelId', 'sequence'],
})
export class PaymentHistoryVoucher {
	@PrimaryKey(uuidColumn('id'))
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(uuidColumn('paymentChannelId'))
	paymentChannelId: string;

	@Property(integerColumn('sequence'))
	sequence: number;

	@Property(amountColumn('cumulativeMicroUsd'))
	cumulativeMicroUsd: string;

	@Property(timestampColumn('timestamp'))
	timestamp: Date;

	@Property(hashColumn('metadata'))
	metadata: Hex;

	@Property(hashColumn('digest'))
	digest: Hex;

	@Property({ ...addressColumn('signerAddress'), nullable: true })
	signerAddress: Address | null;

	@Property({ ...textColumn('signature'), nullable: true })
	signature: Hex | null;

	@Property({ ...timestampColumn('signedAt'), nullable: true })
	signedAt: Date | null;

	@Property(timestampColumn('createdAt'))
	createdAt: Date;
}

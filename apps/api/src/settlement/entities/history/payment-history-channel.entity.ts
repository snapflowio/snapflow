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
	timestampColumn,
	uuidColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'payment_history_channel', readonly: true })
@Index({
	name: 'IDX_payment_history_channel_customer',
	properties: ['customerOrganizationId', 'createdAt'],
})
@Index({
	name: 'IDX_payment_history_channel_host',
	properties: ['hostOrganizationId', 'createdAt'],
})
export class PaymentHistoryChannel {
	@PrimaryKey(uuidColumn('id'))
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(hashColumn('channelId'))
	channelId: Hex;

	@Property(varcharColumn('kind'))
	kind: string;

	@Property(uuidColumn('customerOrganizationId'))
	customerOrganizationId: string;

	@Property({ ...uuidColumn('hostOrganizationId'), nullable: true })
	hostOrganizationId: string | null;

	@Property({ ...uuidColumn('machineId'), nullable: true })
	machineId: string | null;

	@Property(addressColumn('customerAddress'))
	customerAddress: Address;

	@Property(addressColumn('hostAddress'))
	hostAddress: Address;

	@Property(hashColumn('salt'))
	salt: Hex;

	@Property(amountColumn('chargedMicroUsd'))
	chargedMicroUsd: string;

	@Property(amountColumn('issuedMicroUsd'))
	issuedMicroUsd: string;

	@Property(amountColumn('signedMicroUsd'))
	signedMicroUsd: string;

	@Property({ ...uuidColumn('latestVoucherId'), nullable: true })
	latestVoucherId: string | null;

	@Property(amountColumn('claimedMicroUsd'))
	claimedMicroUsd: string;

	@Property(amountColumn('refundedMicroUsd'))
	refundedMicroUsd: string;

	@Property(timestampColumn('coveredAt'))
	coveredAt: Date;

	@Property({ ...timestampColumn('nextIssueAt'), nullable: true })
	nextIssueAt: Date | null;

	@Property({ ...varcharColumn('voucherError'), nullable: true })
	voucherError: string | null;

	@Property({ ...timestampColumn('lastClaimedAt'), nullable: true })
	lastClaimedAt: Date | null;

	@Property(timestampColumn('createdAt'))
	createdAt: Date;

	@Property(timestampColumn('updatedAt'))
	updatedAt: Date;
}

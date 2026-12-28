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
import { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';
import type { ClaimFailure } from '../../utils/escrow/claim-failure.util';
import {
	addressColumn,
	amountColumn,
	createdAtColumn,
	hashColumn,
	integerColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';
import { PaymentVoucher } from '../vouchers/payment-voucher.entity';

const AMOUNT_COLUMNS = [
	'chargedMicroUsd',
	'issuedMicroUsd',
	'signedMicroUsd',
	'claimedMicroUsd',
	'writtenOffMicroUsd',
	'unsignedWrittenOffMicroUsd',
	'creditedMicroUsd',
	'allocatedMicroUsd',
] as const;

@Entity({ tableName: 'payment_channel' })
@Unique({
	name: 'UQ_payment_channel_channel',
	properties: ['chainId', 'contractAddress', 'channelId'],
})
@Unique({
	name: 'UQ_payment_channel_customer',
	properties: ['chainId', 'contractAddress', 'customerOrganizationId'],
})
@Index({
	name: 'IDX_payment_channel_customer_address',
	properties: ['chainId', 'contractAddress', 'customerAddress'],
})
@Index({
	name: 'IDX_payment_channel_customer_organization',
	properties: ['customerOrganizationId'],
})
@Index({
	name: 'IDX_payment_channel_latest_voucher',
	properties: ['latestVoucherId'],
})
@Index({
	name: 'IDX_payment_channel_issue_due',
	expression:
		'create index "IDX_payment_channel_issue_due" on "payment_channel" ("nextIssueAt") where "nextIssueAt" is not null',
})
@Check({
	name: 'CHK_payment_channel_voucher_error',
	expression: `"voucherError" is null or "voucherError" in (${sqlValueList(VoucherLimit)})`,
})
@Check({
	name: 'CHK_payment_channel_amounts',
	expression: `${AMOUNT_COLUMNS.map((column) => `"${column}" >= 0`).join(' and ')} and "signedMicroUsd" <= "issuedMicroUsd" and "claimedMicroUsd" + "writtenOffMicroUsd" <= "signedMicroUsd" and "allocatedMicroUsd" <= "claimedMicroUsd" + "creditedMicroUsd" and "signedMicroUsd" + "unsignedWrittenOffMicroUsd" <= "chargedMicroUsd"`,
})
export class PaymentChannel {
	[OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(integerColumn('chainId'))
	chainId: number;

	@Property(addressColumn('contractAddress'))
	contractAddress: Address;

	@Property(hashColumn('channelId'))
	channelId: Hex;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'customerOrganizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_customer_organization',
	})
	customerOrganizationId: string;

	@Property(addressColumn('customerAddress'))
	customerAddress: Address;

	@Property(hashColumn('salt'))
	salt: Hex;

	@Property(amountColumn('chargedMicroUsd'))
	chargedMicroUsd: string;

	@Property(amountColumn('settledChargedMicroUsd'))
	settledChargedMicroUsd: string;

	@Property(amountColumn('issuedMicroUsd'))
	issuedMicroUsd: string;

	@Property(amountColumn('signedMicroUsd'))
	signedMicroUsd: string;

	@ManyToOne({
		entity: () => PaymentVoucher,
		mapToPk: true,
		joinColumn: 'latestVoucherId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_payment_channel_latest_voucher',
	})
	latestVoucherId: string | null;

	@Property(amountColumn('claimedMicroUsd'))
	claimedMicroUsd: string;

	@Property(amountColumn('writtenOffMicroUsd'))
	writtenOffMicroUsd: string;

	@Property(amountColumn('unsignedWrittenOffMicroUsd'))
	unsignedWrittenOffMicroUsd: string;

	@Property(amountColumn('creditedMicroUsd'))
	creditedMicroUsd: string;

	@Property(amountColumn('allocatedMicroUsd'))
	allocatedMicroUsd: string;

	@Property(timestampColumn('coveredAt'))
	coveredAt: Date;

	@Property({ ...timestampColumn('nextIssueAt'), nullable: true })
	nextIssueAt: Date | null;

	@Property({ ...varcharColumn('voucherError'), nullable: true })
	voucherError: VoucherLimit | null;

	@Property({ ...timestampColumn('lastClaimedAt'), nullable: true })
	lastClaimedAt: Date | null;

	@Property({ ...varcharColumn('claimError'), nullable: true })
	claimError: ClaimFailure | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import {
	EVM_ADDRESS_API_PROPERTY,
	EVM_HASH_PATTERN,
	UINT_STRING_API_PROPERTY,
} from '../constants/settlement.constants';
import { VoucherLimit } from '../enums/voucher-limit.enum';
import { VoucherSigningMode } from '../enums/voucher-signing-mode.enum';
import type {
	MachineChannelSandboxDto,
	MachineSettlementChannelDto,
	MachineSignedVoucherDto,
	MachineVoucherSignerDto,
} from './machine-settlement.dto';

export const NULLABLE_DATE = {
	type: String,
	format: 'date-time',
	nullable: true,
} as const;

const BYTES32_PROPERTY = {
	type: String,
	pattern: EVM_HASH_PATTERN.source,
} as const;

@ApiSchema({ name: 'MachineSignedVoucher' })
class MachineSignedVoucherBridgeDto implements MachineSignedVoucherDto {
	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description: 'Paying funding wallet',
	})
	customer: string;

	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description:
			"Paid host: a machine's host key, or the escrow contract itself for Snapflow's platform charges",
	})
	host: string;

	@ApiProperty({ ...BYTES32_PROPERTY, description: 'The channel salt' })
	salt: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"Total the host may claim over the channel, Snapflow's fee included, in USDC base units (micro-USD); the escrow takes the fee from cumulative totals",
	})
	cumulativeAmount: string;

	@ApiProperty({ ...UINT_STRING_API_PROPERTY, description: 'Unix seconds' })
	timestamp: string;

	@ApiProperty({
		...BYTES32_PROPERTY,
		description:
			'Commitment to the usage receipt chains of the sandboxes the channel paid for when the voucher was issued',
	})
	metadata: string;

	@ApiProperty({ type: 'integer' })
	sequence: number;

	@ApiProperty({ type: String, description: 'EIP-712 digest' })
	digest: string;

	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description: 'The key that signed; claims name it as the signer',
	})
	signer: string;

	@ApiProperty({ type: String })
	signature: string;
}

@ApiSchema({ name: 'MachineVoucherSigner' })
class MachineVoucherSignerBridgeDto implements MachineVoucherSignerDto {
	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	signerAddress: string;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"When the key expires; vouchers it signed stay claimable for the escrow's claim window after it",
	})
	expiresAt: string | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"When the key's thaw ends; vouchers it signed must be claimed before then",
	})
	thawEndsAt: string | null;

	@ApiProperty(NULLABLE_DATE)
	revokedAt: string | null;
}

@ApiSchema({ name: 'MachineChannelSandbox' })
class MachineChannelSandboxBridgeDto implements MachineChannelSandboxDto {
	@ApiProperty()
	sandboxId: string;

	@ApiProperty({ format: 'uuid' })
	placementPriceId: string;

	@ApiProperty(NULLABLE_DATE)
	endedAt: string | null;
}

@ApiSchema({ name: 'MachineSettlementChannel' })
export class MachineSettlementChannelBridgeDto
	implements MachineSettlementChannelDto
{
	@ApiProperty({ format: 'uuid' })
	paymentChannelId: string;

	@ApiProperty({
		type: String,
		description:
			'The escrow channel id: keccak256(chainId, escrow, customer, host, salt)',
	})
	channelId: string;

	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	customerAddress: string;

	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description: "The machine's host key the channel pays",
	})
	hostAddress: string;

	@ApiProperty({ type: String })
	salt: string;

	@ApiProperty({ enum: VoucherSigningMode, enumName: 'VoucherSigningMode' })
	signingMode: VoucherSigningMode;

	@ApiProperty({
		type: MachineChannelSandboxBridgeDto,
		isArray: true,
		description:
			'The sandboxes the channel pays for whose charges are still being metered',
	})
	sandboxes: MachineChannelSandboxBridgeDto[];

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: 'What the channel was charged so far, micro-USD',
	})
	chargedAmount: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: "The channel's claimed total, as indexed",
	})
	claimedAmount: string;

	@ApiProperty({
		type: String,
		format: 'date-time',
		description:
			'Until when a signed voucher covered everything the channel was charged; once it falls more than voucherGraceIntervals behind, the sandboxes are unpaid',
	})
	coveredAt: string;

	@ApiProperty({
		enum: VoucherLimit,
		enumName: 'VoucherLimit',
		nullable: true,
		description:
			"What held the latest voucher below the charges: the customer's balance, monthly spend limit or signer ran short, or the host key it pays was retired",
	})
	voucherLimit: VoucherLimit | null;

	@ApiProperty({
		type: MachineSignedVoucherBridgeDto,
		nullable: true,
		description: 'Latest signed voucher, none before the first one is signed',
	})
	voucher: MachineSignedVoucherBridgeDto | null;

	@ApiProperty({ type: MachineVoucherSignerBridgeDto, nullable: true })
	signer: MachineVoucherSignerBridgeDto | null;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			'What the customer requested to withdraw; claims still draw on it until it unlocks',
	})
	customerPendingAmount: string;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"When the customer's pending withdrawal unlocks, on the escrow's unfrozen clock; Snapflow claims the channel before then",
	})
	customerWithdrawalUnlockAt: string | null;
}

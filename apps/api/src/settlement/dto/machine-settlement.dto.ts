/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { MAX_MARKUP_BPS } from '@snapflow/contracts';
import type { Address, Hex } from 'viem';
import {
	EVM_ADDRESS_API_PROPERTY,
	UINT_STRING_API_PROPERTY,
} from '../constants/settlement.constants';
import { MachinePayoutState } from '../enums/machine-payout-state.enum';
import { VoucherLimit } from '../enums/voucher-limit.enum';
import { VoucherSigningMode } from '../enums/voucher-signing-mode.enum';
import type { HostEarningsState } from '../utils/payouts/host-earnings.util';
import { EscrowWindowsDto } from './escrow.dto';
import { EscrowDomainDto } from './escrow-domain.dto';
import { HostPayoutRegistrationDto } from './host-payout-registration.dto';
import { HostSettlementDto } from './host-settlement.dto';
import { VoucherMessageDto } from './payment-voucher.dto';

const NULLABLE_DATE = {
	type: String,
	format: 'date-time',
	nullable: true,
} as const;

const NULLABLE_ADDRESS = {
	...EVM_ADDRESS_API_PROPERTY,
	nullable: true,
} as const;

@ApiSchema({ name: 'MachineSignedVoucher' })
export class MachineSignedVoucherDto extends VoucherMessageDto {
	@ApiProperty({ type: 'integer' })
	sequence: number;

	@ApiProperty({ type: String, description: 'EIP-712 digest' })
	digest: Hex;

	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description: 'The key that signed; claims name it as the signer',
	})
	signer: Address;

	@ApiProperty({ type: String })
	signature: Hex;
}

@ApiSchema({ name: 'MachineVoucherSigner' })
export class MachineVoucherSignerDto {
	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	signerAddress: Address;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"When the key expires; vouchers it signed stay claimable for the escrow's claim window after it",
	})
	expiresAt: Date | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"When the key's thaw ends; vouchers it signed must be claimed before then",
	})
	thawEndsAt: Date | null;

	@ApiProperty(NULLABLE_DATE)
	revokedAt: Date | null;
}

@ApiSchema({ name: 'MachineChannelSandbox' })
export class MachineChannelSandboxDto {
	@ApiProperty()
	sandboxId: string;

	@ApiProperty({ format: 'uuid' })
	placementPriceId: string;

	@ApiProperty(NULLABLE_DATE)
	endedAt: Date | null;
}

@ApiSchema({ name: 'MachineSettlementChannel' })
export class MachineSettlementChannelDto {
	@ApiProperty({ format: 'uuid' })
	paymentChannelId: string;

	@ApiProperty({
		type: String,
		description:
			'The escrow channel id: keccak256(chainId, escrow, customer, host, salt)',
	})
	channelId: Hex;

	@ApiProperty(EVM_ADDRESS_API_PROPERTY)
	customerAddress: Address;

	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description: "The machine's host key the channel pays",
	})
	hostAddress: Address;

	@ApiProperty({ type: String })
	salt: Hex;

	@ApiProperty({ enum: VoucherSigningMode, enumName: 'VoucherSigningMode' })
	signingMode: VoucherSigningMode;

	@ApiProperty({
		type: MachineChannelSandboxDto,
		isArray: true,
		description:
			'The sandboxes the channel pays for whose charges are still being metered',
	})
	sandboxes: MachineChannelSandboxDto[];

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
	coveredAt: Date;

	@ApiProperty({
		enum: VoucherLimit,
		enumName: 'VoucherLimit',
		nullable: true,
		description:
			"What held the latest voucher below the charges: the customer's balance, monthly spend limit or signer ran short, or the host key it pays was retired",
	})
	voucherLimit: VoucherLimit | null;

	@ApiProperty({
		type: MachineSignedVoucherDto,
		nullable: true,
		description: 'Latest signed voucher, none before the first one is signed',
	})
	voucher: MachineSignedVoucherDto | null;

	@ApiProperty({ type: MachineVoucherSignerDto, nullable: true })
	signer: MachineVoucherSignerDto | null;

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
	customerWithdrawalUnlockAt: Date | null;
}

@ApiSchema({ name: 'MachineRelayFeeQuote' })
export class MachineRelayFeeQuoteDto {
	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: 'Relay fee of a settlement before any claim, micro-USD',
	})
	baseMicroUsd: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: 'What each claim of the batch adds, micro-USD',
	})
	perClaimMicroUsd: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description: 'The most a relay fee may be (MAX_RELAY_FEE)',
	})
	maximumMicroUsd: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"The host key's hostWithdrawalNonceOf, which its next HostWithdrawal commits to",
	})
	hostWithdrawalNonce: string;

	@ApiProperty({
		type: String,
		format: 'date-time',
		description:
			"The settlement chain's clock (block time) when the quote was made; a HostWithdrawal deadline counts its lifetime from it",
	})
	quotedAt: Date;
}

@ApiSchema({ name: 'MachineSettlementRelayer' })
export class MachineSettlementRelayerDto {
	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description:
			"Snapflow's relayer: the relayer a HostWithdrawal sent through the settle endpoint names",
	})
	address: Address;

	@ApiProperty({
		type: 'integer',
		description: 'Most claims one settlement may carry (MAX_BATCH_SIZE)',
	})
	maxBatchSize: number;

	@ApiProperty({
		type: 'integer',
		description: 'Seconds ahead of now the HostWithdrawal deadline should lie',
	})
	signatureLifetimeSeconds: number;

	@ApiProperty({
		type: MachineRelayFeeQuoteDto,
		nullable: true,
		description:
			"The current relay fee quote, priced from the chain's live gas plus the relay fee margin: base + perClaim * claims, at most maximum; null while the chain is unreachable",
	})
	quote: MachineRelayFeeQuoteDto | null;
}

@ApiSchema({ name: 'MachinePayoutPin' })
export class MachinePayoutPinDto {
	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			"The payout address the escrow pays the host key's earnings to, as indexed; null before the first registration",
	})
	current: Address | null;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			'A scheduled payout address change, as indexed; null when none is pending',
	})
	pending: Address | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			'When the pending change takes effect on its own, unless the current payout address cancels it first',
	})
	effectiveAt: Date | null;
}

@ApiSchema({ name: 'MachineHostEarnings' })
export class MachineHostEarningsDto {
	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"Earnings the host key's claims credited that are past the escrow's withdrawal delay: what a settlement with a relay fee withdraws, micro-USD",
	})
	availableAmount: string;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			"Earnings the host key's claims credited that are still inside the escrow's withdrawal delay, micro-USD",
	})
	lockedAmount: string;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			'When the next locked earnings become available; null while none are locked',
	})
	nextUnlockAt: Date | null;

	static from(state: HostEarningsState): MachineHostEarningsDto {
		return {
			availableAmount: state.availableMicroUsd.toString(),
			lockedAmount: state.lockedMicroUsd.toString(),
			nextUnlockAt: state.nextUnlockAt,
		};
	}
}

@ApiSchema({ name: 'MachineSettlementDocument' })
export class MachineSettlementDocumentDto {
	@ApiProperty({
		type: 'integer',
		description: 'Version of this document shape',
	})
	schemaVersion: number;

	@ApiProperty()
	digest: string;

	@ApiProperty({ type: EscrowDomainDto })
	domain: EscrowDomainDto;

	@ApiProperty({ type: EscrowWindowsDto })
	windows: EscrowWindowsDto;

	@ApiProperty({ type: 'integer' })
	voucherIntervalSeconds: number;

	@ApiProperty({ type: 'integer' })
	voucherGraceIntervals: number;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description: "The machine's current host key, null before it enrolled one",
	})
	hostAddress: Address | null;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			"The organization's sanctions-screened payout wallet: the only payout address the host key may register, and the one settlements require the escrow to pay",
	})
	payoutWalletAddress: Address | null;

	@ApiProperty({ type: MachinePayoutPinDto })
	payout: MachinePayoutPinDto;

	@ApiProperty({
		enum: MachinePayoutState,
		enumName: 'MachinePayoutState',
		description:
			"Where the host key's on-chain payout stands against the payout wallet: unregistered, registering, pinned, an approved change pending, or a change to another address pending",
	})
	payoutState: MachinePayoutState;

	@ApiProperty({
		type: HostPayoutRegistrationDto,
		nullable: true,
		description: "The host key's latest payout registration",
	})
	payoutRegistration: HostPayoutRegistrationDto | null;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		nullable: true,
		description:
			"The host key's payoutNonceOf, which its next PayoutAddress commits to; null while the chain is unreachable",
	})
	payoutNonce: string | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			"The earliest claim deadline among the key's unclaimed vouchers; the agent settles on its own before it once only HOST_EXIT_WINDOW remains",
	})
	claimDeadline: Date | null;

	@ApiProperty({
		type: 'integer',
		maximum: MAX_MARKUP_BPS,
		description:
			"Snapflow's markup, fixed by the escrow: the escrow takes platformFee(cumulative) = cumulative * markup / (10000 + markup) of each channel's claims as its fee",
	})
	platformMarkupBps: number;

	@ApiProperty({
		...UINT_STRING_API_PROPERTY,
		description:
			'What a payout must bring the host after its relay fee, micro-USD, before the agent settles; smaller earnings carry over, and Snapflow claims any that near a deadline into the credited balance at its own gas',
	})
	payoutMinimumMicroUsd: string;

	@ApiProperty({
		type: MachineHostEarningsDto,
		nullable: true,
		description:
			"The host key's credited earnings read from the escrow: claims lock them for the withdrawal delay, and a settlement withdraws only the available part; null without a host key or while the chain is unreachable",
	})
	earnings: MachineHostEarningsDto | null;

	@ApiProperty({ type: MachineSettlementRelayerDto })
	relayer: MachineSettlementRelayerDto;

	@ApiProperty({
		type: HostSettlementDto,
		nullable: true,
		description: "The host key's latest settlement",
	})
	latestSettlement: HostSettlementDto | null;

	@ApiProperty({ type: MachineSettlementChannelDto, isArray: true })
	channels: MachineSettlementChannelDto[];
}

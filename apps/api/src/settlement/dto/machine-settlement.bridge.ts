/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema, getSchemaPath } from '@nestjs/swagger';
import { MAX_MARKUP_BPS } from '@snapflow/contracts';
import {
	EVM_ADDRESS_API_PROPERTY,
	EVM_HASH_PATTERN,
	UINT_STRING_API_PROPERTY,
} from '../constants/settlement.constants';
import { MachinePayoutState } from '../enums/machine-payout-state.enum';
import { VoucherLimit } from '../enums/voucher-limit.enum';
import { VoucherSigningMode } from '../enums/voucher-signing-mode.enum';
import type { EscrowWindowsDto } from './escrow.dto';
import type { EscrowDomainDto } from './escrow-domain.dto';
import type { HostPayoutRegistrationDto } from './host-payout-registration.dto';
import type { HostSettlementDto } from './host-settlement.dto';
import type {
	MachineChannelSandboxDto,
	MachineHostEarningsDto,
	MachinePayoutPinDto,
	MachineRelayFeeQuoteDto,
	MachineSettlementChannelDto,
	MachineSettlementDocumentDto,
	MachineSettlementRelayerDto,
	MachineSignedVoucherDto,
	MachineVoucherSignerDto,
} from './machine-settlement.dto';

const NULLABLE_DATE = {
	type: String,
	format: 'date-time',
	nullable: true,
} as const;

const NULLABLE_ADDRESS = {
	...EVM_ADDRESS_API_PROPERTY,
	nullable: true,
} as const;

const BYTES32_PROPERTY = {
	type: String,
	pattern: EVM_HASH_PATTERN.source,
} as const;

function componentRef(name: string) {
	return { allOf: [{ $ref: getSchemaPath(name) }] };
}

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
class MachineSettlementChannelBridgeDto implements MachineSettlementChannelDto {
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

@ApiSchema({ name: 'MachineRelayFeeQuote' })
class MachineRelayFeeQuoteBridgeDto implements MachineRelayFeeQuoteDto {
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
	quotedAt: string;
}

@ApiSchema({ name: 'MachineSettlementRelayer' })
class MachineSettlementRelayerBridgeDto implements MachineSettlementRelayerDto {
	@ApiProperty({
		...EVM_ADDRESS_API_PROPERTY,
		description:
			"Snapflow's relayer: the relayer a HostWithdrawal sent through the settle endpoint names",
	})
	address: string;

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
		type: MachineRelayFeeQuoteBridgeDto,
		nullable: true,
		description:
			"The current relay fee quote, priced from the chain's live gas plus the relay fee margin: base + perClaim * claims, at most maximum; null while the chain is unreachable",
	})
	quote: MachineRelayFeeQuoteBridgeDto | null;
}

@ApiSchema({ name: 'MachinePayoutPin' })
class MachinePayoutPinBridgeDto implements MachinePayoutPinDto {
	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			"The payout address the escrow pays the host key's earnings to, as indexed; null before the first registration",
	})
	current: string | null;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			'A scheduled payout address change, as indexed; null when none is pending',
	})
	pending: string | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			'When the pending change takes effect on its own, unless the current payout address cancels it first',
	})
	effectiveAt: string | null;
}

@ApiSchema({ name: 'MachineHostEarnings' })
class MachineHostEarningsBridgeDto implements MachineHostEarningsDto {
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
	nextUnlockAt: string | null;
}

@ApiSchema({ name: 'MachineSettlementDocument' })
export class MachineSettlementDocumentBridgeDto
	implements MachineSettlementDocumentDto
{
	@ApiProperty({
		type: 'integer',
		description: 'Version of this document shape',
	})
	schemaVersion: number;

	@ApiProperty()
	digest: string;

	@ApiProperty(componentRef('EscrowDomain'))
	domain: EscrowDomainDto;

	@ApiProperty(componentRef('EscrowWindows'))
	windows: EscrowWindowsDto;

	@ApiProperty({ type: 'integer' })
	voucherIntervalSeconds: number;

	@ApiProperty({ type: 'integer' })
	voucherGraceIntervals: number;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description: "The machine's current host key, null before it enrolled one",
	})
	hostAddress: string | null;

	@ApiProperty({
		...NULLABLE_ADDRESS,
		description:
			"The organization's sanctions-screened payout wallet: the only payout address the host key may register, and the one settlements require the escrow to pay",
	})
	payoutWalletAddress: string | null;

	@ApiProperty({ type: MachinePayoutPinBridgeDto })
	payout: MachinePayoutPinBridgeDto;

	@ApiProperty({
		enum: MachinePayoutState,
		enumName: 'MachinePayoutState',
		description:
			"Where the host key's on-chain payout stands against the payout wallet: unregistered, registering, pinned, an approved change pending, or a change to another address pending",
	})
	payoutState: MachinePayoutState;

	@ApiProperty({
		...componentRef('HostPayoutRegistration'),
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
	claimDeadline: string | null;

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
		type: MachineHostEarningsBridgeDto,
		nullable: true,
		description:
			"The host key's credited earnings read from the escrow: claims lock them for the withdrawal delay, and a settlement withdraws only the available part; null without a host key or while the chain is unreachable",
	})
	earnings: MachineHostEarningsBridgeDto | null;

	@ApiProperty({ type: MachineSettlementRelayerBridgeDto })
	relayer: MachineSettlementRelayerBridgeDto;

	@ApiProperty({
		...componentRef('HostSettlement'),
		nullable: true,
		description: "The host key's latest settlement",
	})
	latestSettlement: HostSettlementDto | null;

	@ApiProperty({ type: MachineSettlementChannelBridgeDto, isArray: true })
	channels: MachineSettlementChannelBridgeDto[];
}

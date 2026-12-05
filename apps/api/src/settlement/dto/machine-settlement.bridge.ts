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
import { contractId } from '@snapflow/schemas/common/utils/contract.util';
import type * as z from 'zod';
import {
	EVM_ADDRESS_API_PROPERTY,
	UINT_STRING_API_PROPERTY,
} from '../constants/settlement.constants';
import { MachinePayoutState } from '../enums/machine-payout-state.enum';
import { type EscrowWindowsDto, escrowWindowsSchema } from './escrow.dto';
import { type EscrowDomainDto, escrowDomainSchema } from './escrow-domain.dto';
import {
	type HostPayoutRegistrationDto,
	hostPayoutRegistrationSchema,
} from './host-payout-registration.dto';
import {
	type HostSettlementDto,
	hostSettlementSchema,
} from './host-settlement.dto';
import type {
	MachineHostEarningsDto,
	MachinePayoutPinDto,
	MachineRelayFeeQuoteDto,
	MachineSettlementDocumentDto,
	MachineSettlementRelayerDto,
} from './machine-settlement.dto';
import {
	MachineSettlementChannelBridgeDto,
	NULLABLE_DATE,
} from './machine-settlement-channel.bridge';

const NULLABLE_ADDRESS = {
	...EVM_ADDRESS_API_PROPERTY,
	nullable: true,
} as const;

function componentRef(schema: z.ZodType) {
	return { allOf: [{ $ref: getSchemaPath(contractId(schema)) }] };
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

	@ApiProperty(componentRef(escrowDomainSchema))
	domain: EscrowDomainDto;

	@ApiProperty(componentRef(escrowWindowsSchema))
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
		...componentRef(hostPayoutRegistrationSchema),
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
		...componentRef(hostSettlementSchema),
		nullable: true,
		description: "The host key's latest settlement",
	})
	latestSettlement: HostSettlementDto | null;

	@ApiProperty({ type: MachineSettlementChannelBridgeDto, isArray: true })
	channels: MachineSettlementChannelBridgeDto[];
}

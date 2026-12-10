/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_MARKUP_BPS } from '@snapflow/contracts/escrow';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { machinePayoutStateSchema } from '../enums/machine-payout-state.enum';
import { voucherLimitSchema } from '../enums/voucher-limit.enum';
import { voucherSigningModeSchema } from '../enums/voucher-signing-mode.enum';
import type { HostEarningsState } from '../utils/payouts/host-earnings.util';
import { escrowWindowsSchema } from './escrow.dto';
import { escrowDomainSchema } from './escrow-domain.dto';
import { evmAddress } from './fields/evm.field';
import { hostPayoutRegistrationSchema } from './host-payout-registration.dto';
import { hostSettlementSchema } from './host-settlement.dto';
import { voucherMessageFields } from './payment-voucher.dto';

const machineSignedVoucherSchema = contract(
	'MachineSignedVoucher',
	voucherMessageFields.extend({
		sequence: z.int(),
		digest: z.string().meta({ description: 'EIP-712 digest' }),
		signer: evmAddress.meta({
			description: 'The key that signed; claims name it as the signer',
		}),
		signature: z.string(),
	})
);

export type MachineSignedVoucherDto = z.input<
	typeof machineSignedVoucherSchema
>;

const machineVoucherSignerSchema = contract(
	'MachineVoucherSigner',
	z.object({
		signerAddress: evmAddress,
		expiresAt: nullableTimestamp.meta({
			description:
				"When the key expires; vouchers it signed stay claimable for the escrow's claim window after it",
		}),
		thawEndsAt: nullableTimestamp.meta({
			description:
				"When the key's thaw ends; vouchers it signed must be claimed before then",
		}),
		revokedAt: nullableTimestamp,
	})
);

export type MachineVoucherSignerDto = z.input<
	typeof machineVoucherSignerSchema
>;

const machineChannelSandboxSchema = contract(
	'MachineChannelSandbox',
	z.object({
		sandboxId: z.string(),
		placementPriceId: z.uuid(),
		endedAt: nullableTimestamp,
	})
);

export type MachineChannelSandboxDto = z.input<
	typeof machineChannelSandboxSchema
>;

const machineSettlementChannelSchema = contract(
	'MachineSettlementChannel',
	z.object({
		paymentChannelId: z.uuid(),
		channelId: z.string().meta({
			description:
				'The escrow channel id: keccak256(chainId, escrow, customer, host, salt)',
		}),
		customerAddress: evmAddress,
		hostAddress: evmAddress.meta({
			description: "The machine's host key the channel pays",
		}),
		salt: z.string(),
		signingMode: voucherSigningModeSchema,
		sandboxes: z.array(machineChannelSandboxSchema).meta({
			description:
				'The sandboxes the channel pays for whose charges are still being metered',
		}),
		chargedAmount: decimalString.meta({
			description: 'What the channel was charged so far, micro-USD',
		}),
		claimedAmount: decimalString.meta({
			description: "The channel's claimed total, as indexed",
		}),
		coveredAt: z.iso.datetime().meta({
			description:
				'Until when a signed voucher covered everything the channel was charged; once it falls more than voucherGraceIntervals behind, the sandboxes are unpaid',
		}),
		voucherLimit: voucherLimitSchema.nullable().meta({
			description:
				"What held the latest voucher below the charges: the customer's balance, monthly spend limit or signer ran short, or the host key it pays was retired",
		}),
		voucher: machineSignedVoucherSchema.nullable().meta({
			description: 'Latest signed voucher, none before the first one is signed',
		}),
		signer: machineVoucherSignerSchema.nullable(),
		customerPendingAmount: decimalString.meta({
			description:
				'What the customer requested to withdraw; claims still draw on it until it unlocks',
		}),
		customerWithdrawalUnlockAt: nullableTimestamp.meta({
			description:
				"When the customer's pending withdrawal unlocks, on the escrow's unfrozen clock; Snapflow claims the channel before then",
		}),
	})
);

export type MachineSettlementChannelDto = z.input<
	typeof machineSettlementChannelSchema
>;

const machineRelayFeeQuoteSchema = contract(
	'MachineRelayFeeQuote',
	z.object({
		baseMicroUsd: decimalString.meta({
			description: 'Relay fee of a settlement before any claim, micro-USD',
		}),
		perClaimMicroUsd: decimalString.meta({
			description: 'What each claim of the batch adds, micro-USD',
		}),
		maximumMicroUsd: decimalString.meta({
			description: 'The most a relay fee may be (MAX_RELAY_FEE)',
		}),
		hostWithdrawalNonce: decimalString.meta({
			description:
				"The host key's hostWithdrawalNonceOf, which its next HostWithdrawal commits to",
		}),
		quotedAt: z.iso.datetime().meta({
			description:
				"The settlement chain's clock (block time) when the quote was made; a HostWithdrawal deadline counts its lifetime from it",
		}),
	})
);

export type MachineRelayFeeQuoteDto = z.input<
	typeof machineRelayFeeQuoteSchema
>;

const machineSettlementRelayerSchema = contract(
	'MachineSettlementRelayer',
	z.object({
		address: evmAddress.meta({
			description:
				"Snapflow's relayer: the relayer a HostWithdrawal sent through the settle endpoint names",
		}),
		maxBatchSize: z.int().meta({
			description: 'Most claims one settlement may carry (MAX_BATCH_SIZE)',
		}),
		signatureLifetimeSeconds: z.int().meta({
			description:
				'Seconds ahead of now the HostWithdrawal deadline should lie',
		}),
		quote: machineRelayFeeQuoteSchema.nullable().meta({
			description:
				"The current relay fee quote, priced from the chain's live gas plus the relay fee margin: base + perClaim * claims, at most maximum; null while the chain is unreachable",
		}),
	})
);

export type MachineSettlementRelayerDto = z.input<
	typeof machineSettlementRelayerSchema
>;

const machinePayoutPinSchema = contract(
	'MachinePayoutPin',
	z.object({
		current: evmAddress.nullable().meta({
			description:
				"The payout address the escrow pays the host key's earnings to, as indexed; null before the first registration",
		}),
		pending: evmAddress.nullable().meta({
			description:
				'A scheduled payout address change, as indexed; null when none is pending',
		}),
		effectiveAt: nullableTimestamp.meta({
			description:
				'When the pending change takes effect on its own, unless the current payout address cancels it first',
		}),
	})
);

export type MachinePayoutPinDto = z.input<typeof machinePayoutPinSchema>;

const machineHostEarningsSchema = contract(
	'MachineHostEarnings',
	z.object({
		availableAmount: decimalString.meta({
			description:
				"Earnings the host key's claims credited that are past the escrow's withdrawal delay: what a settlement with a relay fee withdraws, micro-USD",
		}),
		lockedAmount: decimalString.meta({
			description:
				"Earnings the host key's claims credited that are still inside the escrow's withdrawal delay, micro-USD",
		}),
		nextUnlockAt: nullableTimestamp.meta({
			description:
				'When the next locked earnings become available; null while none are locked',
		}),
	})
);

export type MachineHostEarningsDto = z.input<typeof machineHostEarningsSchema>;

export function toMachineHostEarningsDto(
	state: HostEarningsState
): MachineHostEarningsDto {
	return {
		availableAmount: state.availableMicroUsd.toString(),
		lockedAmount: state.lockedMicroUsd.toString(),
		nextUnlockAt: toIsoStringOrNull(state.nextUnlockAt),
	};
}

export const machineSettlementDocumentSchema = contract(
	'MachineSettlementDocument',
	z.object({
		digest: z.string(),
		domain: escrowDomainSchema,
		windows: escrowWindowsSchema,
		voucherIntervalSeconds: z.int(),
		voucherGraceIntervals: z.int(),
		hostAddress: evmAddress.nullable().meta({
			description:
				"The machine's current host key, null before it enrolled one",
		}),
		draining: z.boolean().meta({
			description:
				'True while the machine drains; the agent then settles every channel instead of only the due ones',
		}),
		payoutWalletAddress: evmAddress.nullable().meta({
			description:
				"The organization's sanctions-screened payout wallet: the only payout address the host key may register, and the one settlements require the escrow to pay",
		}),
		payout: machinePayoutPinSchema,
		payoutState: machinePayoutStateSchema.meta({
			description:
				"Where the host key's on-chain payout stands against the payout wallet: unregistered, registering, pinned, an approved change pending, or a change to another address pending",
		}),
		payoutRegistration: hostPayoutRegistrationSchema.nullable().meta({
			description: "The host key's latest payout registration",
		}),
		payoutNonce: decimalString.nullable().meta({
			description:
				"The host key's payoutNonceOf, which its next PayoutAddress commits to; null while the chain is unreachable",
		}),
		claimDeadline: nullableTimestamp.meta({
			description:
				"The earliest claim deadline among the key's unclaimed vouchers; the agent settles on its own before it once only HOST_EXIT_WINDOW remains",
		}),
		platformMarkupBps: z.int().max(MAX_MARKUP_BPS).meta({
			description:
				"Snapflow's markup, fixed by the escrow: the escrow takes platformFee(cumulative) = cumulative * markup / (10000 + markup) of each channel's claims as its fee",
		}),
		payoutMinimumMicroUsd: decimalString.meta({
			description:
				'What a payout must bring the host after its relay fee, micro-USD, before the agent settles; smaller earnings carry over, and Snapflow claims any that near a deadline into the credited balance at its own gas',
		}),
		earnings: machineHostEarningsSchema.nullable().meta({
			description:
				"The host key's credited earnings read from the escrow: claims lock them for the withdrawal delay, and a settlement withdraws only the available part; null without a host key or while the chain is unreachable",
		}),
		relayer: machineSettlementRelayerSchema,
		latestSettlement: hostSettlementSchema.nullable().meta({
			description: "The host key's latest settlement",
		}),
		channels: z.array(machineSettlementChannelSchema),
	})
);

export type MachineSettlementDocumentDto = z.input<
	typeof machineSettlementDocumentSchema
>;

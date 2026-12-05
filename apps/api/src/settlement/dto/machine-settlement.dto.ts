/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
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

const machineSignedVoucherSchema = voucherMessageFields.extend({
	sequence: z.int(),
	digest: z.string(),
	signer: evmAddress,
	signature: z.string(),
});

export type MachineSignedVoucherDto = z.input<
	typeof machineSignedVoucherSchema
>;

const machineVoucherSignerSchema = z.object({
	signerAddress: evmAddress,
	expiresAt: z.iso.datetime().nullable(),
	thawEndsAt: z.iso.datetime().nullable(),
	revokedAt: z.iso.datetime().nullable(),
});

export type MachineVoucherSignerDto = z.input<
	typeof machineVoucherSignerSchema
>;

const machineChannelSandboxSchema = z.object({
	sandboxId: z.string(),
	placementPriceId: z.uuid(),
	endedAt: z.iso.datetime().nullable(),
});

export type MachineChannelSandboxDto = z.input<
	typeof machineChannelSandboxSchema
>;

const machineSettlementChannelSchema = z.object({
	paymentChannelId: z.uuid(),
	channelId: z.string(),
	customerAddress: evmAddress,
	hostAddress: evmAddress,
	salt: z.string(),
	signingMode: voucherSigningModeSchema,
	sandboxes: z.array(machineChannelSandboxSchema),
	chargedAmount: decimalString,
	claimedAmount: decimalString,
	coveredAt: z.iso.datetime(),
	voucherLimit: voucherLimitSchema.nullable(),
	voucher: machineSignedVoucherSchema.nullable(),
	signer: machineVoucherSignerSchema.nullable(),
	customerPendingAmount: decimalString,
	customerWithdrawalUnlockAt: z.iso.datetime().nullable(),
});

export type MachineSettlementChannelDto = z.input<
	typeof machineSettlementChannelSchema
>;

const machineRelayFeeQuoteSchema = z.object({
	baseMicroUsd: decimalString,
	perClaimMicroUsd: decimalString,
	maximumMicroUsd: decimalString,
	hostWithdrawalNonce: decimalString,
	quotedAt: z.iso.datetime(),
});

export type MachineRelayFeeQuoteDto = z.input<
	typeof machineRelayFeeQuoteSchema
>;

const machineSettlementRelayerSchema = z.object({
	address: evmAddress,
	maxBatchSize: z.int(),
	signatureLifetimeSeconds: z.int(),
	quote: machineRelayFeeQuoteSchema.nullable(),
});

export type MachineSettlementRelayerDto = z.input<
	typeof machineSettlementRelayerSchema
>;

const machinePayoutPinSchema = z.object({
	current: evmAddress.nullable(),
	pending: evmAddress.nullable(),
	effectiveAt: z.iso.datetime().nullable(),
});

export type MachinePayoutPinDto = z.input<typeof machinePayoutPinSchema>;

const machineHostEarningsSchema = z.object({
	availableAmount: decimalString,
	lockedAmount: decimalString,
	nextUnlockAt: z.iso.datetime().nullable(),
});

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

const machineSettlementDocumentSchema = z.object({
	schemaVersion: z.int(),
	digest: z.string(),
	domain: escrowDomainSchema,
	windows: escrowWindowsSchema,
	voucherIntervalSeconds: z.int(),
	voucherGraceIntervals: z.int(),
	hostAddress: evmAddress.nullable(),
	payoutWalletAddress: evmAddress.nullable(),
	payout: machinePayoutPinSchema,
	payoutState: machinePayoutStateSchema,
	payoutRegistration: hostPayoutRegistrationSchema.nullable(),
	payoutNonce: decimalString.nullable(),
	claimDeadline: z.iso.datetime().nullable(),
	platformMarkupBps: z.int(),
	payoutMinimumMicroUsd: decimalString,
	earnings: machineHostEarningsSchema.nullable(),
	relayer: machineSettlementRelayerSchema,
	latestSettlement: hostSettlementSchema.nullable(),
	channels: z.array(machineSettlementChannelSchema),
});

export type MachineSettlementDocumentDto = z.input<
	typeof machineSettlementDocumentSchema
>;

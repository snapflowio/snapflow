/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowDomain } from '@snapflow/contracts/escrow';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { PAYMENT_CHANNEL_QUERY } from '../constants/payment-channel.constants';
import type { PaymentChannel } from '../entities/payment-channel.entity';
import type { PaymentChannelCharge } from '../entities/payment-channel-charge.entity';
import type { PaymentVoucher } from '../entities/payment-voucher.entity';
import { paymentChannelKindSchema } from '../enums/payment-channel-kind.enum';
import { voucherLimitSchema } from '../enums/voucher-limit.enum';
import { voucherSigningModeSchema } from '../enums/voucher-signing-mode.enum';
import type { ChannelVoucher } from '../types/payment-channel.types';
import { refundDue } from '../utils/channels/channel-charge.util';
import { escrowDomainSchema, toEscrowDomainDto } from './escrow-domain.dto';
import { evmAddress } from './fields/evm.field';
import {
	paymentVoucherSchema,
	toPaymentVoucherDto,
} from './payment-voucher.dto';
import { settlementPartyPageQueryShape } from './settlement-party-query.dto';

const paymentChannelChargeSchema = contract(
	'PaymentChannelCharge',
	z.object({
		placementPriceId: z.uuid(),
		sandboxId: z.string(),
		chargedMicroUsd: decimalString.meta({
			description: 'What the placement price was charged so far, micro-USD',
		}),
		endedAt: nullableTimestamp,
	})
);

type PaymentChannelChargeDto = z.input<typeof paymentChannelChargeSchema>;

function toPaymentChannelChargeDto(
	charge: PaymentChannelCharge
): PaymentChannelChargeDto {
	return {
		placementPriceId: charge.placementPriceId,
		sandboxId: charge.sandboxId,
		chargedMicroUsd: charge.chargedMicroUsd,
		endedAt: toIsoStringOrNull(charge.endedAt),
	};
}

export const paymentChannelSchema = contract(
	'PaymentChannel',
	z.object({
		id: z.uuid(),
		kind: paymentChannelKindSchema,
		channelId: z.string().meta({
			description:
				'The escrow channel id: keccak256(chainId, escrow, customer, host, salt)',
		}),
		signingMode: voucherSigningModeSchema,
		customerAddress: evmAddress.meta({ description: 'Paying funding wallet' }),
		hostAddress: evmAddress.meta({
			description:
				"Paid host: the machine's host key, or the escrow contract itself for a platform channel, whose claims all go to Snapflow's fees",
		}),
		salt: z.string(),
		machineId: z.uuid().nullable().meta({
			description: 'The paid machine; null for a platform channel',
		}),
		chargedMicroUsd: decimalString.meta({
			description:
				'What the channel was charged so far, micro-USD; never less than the latest signed voucher, which binds the customer',
		}),
		refundDueMicroUsd: decimalString.meta({
			description:
				"What credits granted after a voucher was signed took off charges it already bound the customer to pay, micro-USD, less what was already refunded; the channel's later charges absorb it and what is left is refunded by hand from the fee wallet",
		}),
		refundedMicroUsd: decimalString.meta({
			description:
				'What was refunded by hand from the fee wallet so far, micro-USD',
		}),
		issuedMicroUsd: decimalString.meta({
			description: 'Cumulative amount of the latest voucher, micro-USD',
		}),
		signedMicroUsd: decimalString.meta({
			description: 'Cumulative amount of the latest signed voucher, micro-USD',
		}),
		claimedMicroUsd: decimalString.meta({
			description: 'Claimed so far, micro-USD, as indexed',
		}),
		coveredAt: z.iso.datetime().meta({
			description:
				'Until when a signed voucher covered everything the channel was charged',
		}),
		voucherError: voucherLimitSchema.nullable().meta({
			description: 'What held the latest voucher below the charges',
		}),
		lastClaimedAt: nullableTimestamp,
		charges: z.array(paymentChannelChargeSchema).meta({
			description:
				'The placement prices of the channel whose charges are still being metered',
		}),
		latestVoucher: paymentVoucherSchema.nullable(),
		createdAt: z.iso.datetime(),
	})
);

export type PaymentChannelDto = z.input<typeof paymentChannelSchema>;

export function toPaymentChannelDto(
	channel: PaymentChannel,
	charges: readonly PaymentChannelCharge[],
	latest: PaymentVoucher | undefined
): PaymentChannelDto {
	return {
		id: channel.id,
		kind: channel.kind,
		channelId: channel.channelId,
		signingMode: channel.signingMode,
		customerAddress: channel.customerAddress,
		hostAddress: channel.hostAddress,
		salt: channel.salt,
		machineId: channel.machineId,
		chargedMicroUsd: channel.chargedMicroUsd,
		refundDueMicroUsd: refundDue(channel, charges).toString(),
		refundedMicroUsd: channel.refundedMicroUsd,
		issuedMicroUsd: channel.issuedMicroUsd,
		signedMicroUsd: channel.signedMicroUsd,
		claimedMicroUsd: channel.claimedMicroUsd,
		coveredAt: channel.coveredAt.toISOString(),
		voucherError: channel.voucherError,
		lastClaimedAt: toIsoStringOrNull(channel.lastClaimedAt),
		charges: charges
			.filter(({ settledAt }) => settledAt === null)
			.map(toPaymentChannelChargeDto),
		latestVoucher: latest ? toPaymentVoucherDto(channel, latest) : null,
		createdAt: channel.createdAt.toISOString(),
	};
}

export const paymentChannelPageSchema = cursorPage(
	'PaymentChannelPage',
	paymentChannelSchema
);

export type PaymentChannelPageDto = z.input<typeof paymentChannelPageSchema>;

export const listPaymentChannelsQuerySchema = z.strictObject({
	...settlementPartyPageQueryShape,
	limit: pageLimit(PAYMENT_CHANNEL_QUERY),
});

export type ListPaymentChannelsQueryDto = z.output<
	typeof listPaymentChannelsQuerySchema
>;

const pendingVoucherSchema = contract(
	'PendingVoucher',
	z.object({
		paymentChannelId: z.uuid(),
		machineId: z.uuid().nullable(),
		voucher: paymentVoucherSchema,
	})
);

type PendingVoucherDto = z.input<typeof pendingVoucherSchema>;

function toPendingVoucherDto({
	channel,
	voucher,
}: ChannelVoucher): PendingVoucherDto {
	return {
		paymentChannelId: channel.id,
		machineId: channel.machineId,
		voucher: toPaymentVoucherDto(channel, voucher),
	};
}

export const pendingVouchersSchema = contract(
	'PendingVouchers',
	z.object({
		domain: escrowDomainSchema.meta({
			description: 'EIP-712 domain every voucher is signed under',
		}),
		vouchers: z.array(pendingVoucherSchema),
	})
);

export type PendingVouchersDto = z.input<typeof pendingVouchersSchema>;

export function toPendingVouchersDto(
	domain: EscrowDomain,
	pending: readonly ChannelVoucher[]
): PendingVouchersDto {
	return {
		domain: toEscrowDomainDto(domain),
		vouchers: pending.map(toPendingVoucherDto),
	};
}

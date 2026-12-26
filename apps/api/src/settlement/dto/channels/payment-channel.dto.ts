/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import type { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import type { PaymentVoucher } from '../../entities/vouchers/payment-voucher.entity';
import { chargeKindSchema } from '../../enums/channels/charge-kind.enum';
import { voucherLimitSchema } from '../../enums/vouchers/voucher-limit.enum';
import { billableMicroUsd } from '../../utils/channels/channel-charge.util';
import { evmAddress } from '../fields/evm.field';
import {
	paymentVoucherSchema,
	toPaymentVoucherDto,
} from '../vouchers/payment-voucher.dto';

const paymentChannelChargeSchema = contract(
	'PaymentChannelCharge',
	z.object({
		kind: chargeKindSchema,
		placementPriceId: z.uuid().nullable().meta({
			description: 'The workload price charged; null for other kinds',
		}),
		sandboxId: z.string().nullable().meta({
			description: 'The workload charged; null for other kinds',
		}),
		volumeId: z.uuid().nullable().meta({
			description: 'The volume charged; null for other kinds',
		}),
		machineId: z.uuid().nullable().meta({
			description: 'The machine that ran the workload or held the volume',
		}),
		priceMicroUsd: decimalString.meta({
			description: 'What was charged so far, micro-USD',
		}),
		collectedMicroUsd: decimalString.meta({
			description: 'What claims collected toward the charge, micro-USD',
		}),
		startedAt: z.iso.datetime(),
		endedAt: nullableTimestamp,
	})
);

type PaymentChannelChargeDto = z.input<typeof paymentChannelChargeSchema>;

function toPaymentChannelChargeDto(
	charge: PaymentChannelCharge
): PaymentChannelChargeDto {
	return {
		kind: charge.kind,
		placementPriceId: charge.placementPriceId,
		sandboxId: charge.workloadId,
		volumeId: charge.volumeId,
		machineId: charge.machineId,
		priceMicroUsd: charge.priceMicroUsd,
		collectedMicroUsd: charge.collectedMicroUsd,
		startedAt: charge.startedAt.toISOString(),
		endedAt: toIsoStringOrNull(charge.endedAt),
	};
}

export const paymentChannelSchema = contract(
	'PaymentChannel',
	z.object({
		id: z.uuid(),
		channelId: z.string().meta({
			description:
				'The escrow channel id: keccak256(chainId, escrow, customer, salt)',
		}),
		customerAddress: evmAddress.meta({ description: 'Paying team wallet' }),
		salt: z.string().meta({
			description: 'keccak256 of the organization id: one channel per team',
		}),
		chargedMicroUsd: decimalString.meta({
			description:
				'What the channel was charged so far, micro-USD, without usage that was written off before a voucher covered it; never less than the latest signed voucher, which binds the customer',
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
		writtenOffMicroUsd: decimalString.meta({
			description:
				'Signed but no longer claimable, written off as bad debt, micro-USD',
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
			description: 'The charges of the channel that are still being metered',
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
		channelId: channel.channelId,
		customerAddress: channel.customerAddress,
		salt: channel.salt,
		chargedMicroUsd: billableMicroUsd(channel).toString(),
		issuedMicroUsd: channel.issuedMicroUsd,
		signedMicroUsd: channel.signedMicroUsd,
		claimedMicroUsd: channel.claimedMicroUsd,
		writtenOffMicroUsd: channel.writtenOffMicroUsd,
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

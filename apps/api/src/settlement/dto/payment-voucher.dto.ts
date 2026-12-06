/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	decimalString,
	hexString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { FIRST_VOUCHER_SEQUENCE } from '../constants/payment-channel.constants';
import {
	PAYMENT_WALLET_LIMITS,
	SIGNATURE_PATTERN,
} from '../constants/payment-wallet.constants';
import type { PaymentVoucher } from '../entities/payment-voucher.entity';
import { voucherMessage } from '../utils/vouchers/voucher-message.util';
import { bytes32Hex, evmAddress } from './fields/evm.field';

type VoucherChannel = Parameters<typeof voucherMessage>[0];

export const voucherMessageFields = z.object({
	customer: evmAddress.meta({ description: 'Paying funding wallet' }),
	host: evmAddress.meta({
		description:
			"Paid host: a machine's host key, or the escrow contract itself for Snapflow's platform charges",
	}),
	salt: bytes32Hex.meta({ description: 'The channel salt' }),
	cumulativeAmount: decimalString.meta({
		description:
			"Total the host may claim over the channel, Snapflow's fee included, in USDC base units (micro-USD); the escrow takes the fee from cumulative totals",
	}),
	timestamp: decimalString.meta({ description: 'Unix seconds' }),
	metadata: bytes32Hex.meta({
		description:
			'Commitment to the usage receipt chains of the sandboxes the channel paid for when the voucher was issued',
	}),
});

const voucherMessageSchema = contract('VoucherMessage', voucherMessageFields);

export type VoucherMessageDto = z.input<typeof voucherMessageSchema>;

export function toVoucherMessageDto(
	channel: VoucherChannel,
	voucher: PaymentVoucher
): VoucherMessageDto {
	const message = voucherMessage(channel, voucher);
	return {
		...message,
		cumulativeAmount: message.cumulativeAmount.toString(),
		timestamp: message.timestamp.toString(),
	};
}

export const paymentVoucherSchema = contract(
	'PaymentVoucher',
	z.object({
		sequence: z.int(),
		message: voucherMessageSchema,
		digest: bytes32Hex.meta({
			description: 'EIP-712 digest of the voucher under the escrow domain',
		}),
		issuedAt: z.iso.datetime(),
		signerAddress: evmAddress.nullable(),
		signature: z.string().nullable(),
		signedAt: nullableTimestamp,
	})
);

export type PaymentVoucherDto = z.input<typeof paymentVoucherSchema>;

export function toPaymentVoucherDto(
	channel: VoucherChannel,
	voucher: PaymentVoucher
): PaymentVoucherDto {
	return {
		sequence: voucher.sequence,
		message: toVoucherMessageDto(channel, voucher),
		digest: voucher.digest,
		issuedAt: voucher.createdAt.toISOString(),
		signerAddress: voucher.signerAddress,
		signature: voucher.signature,
		signedAt: toIsoStringOrNull(voucher.signedAt),
	};
}

export const submitVoucherSignatureSchema = contract(
	'SubmitVoucherSignature',
	z.strictObject({
		paymentChannelId: z.uuid().meta({ description: 'The payment channel' }),
		sequence: z.int().min(FIRST_VOUCHER_SEQUENCE),
		signer: evmAddress.meta({
			description:
				'The funding wallet itself or one of the signer keys it authorized in the escrow',
		}),
		signature: hexString(SIGNATURE_PATTERN)
			.max(PAYMENT_WALLET_LIMITS.SIGNATURE_MAX_LENGTH)
			.meta({ description: 'EIP-712 signature of the voucher message' }),
	})
);

export type SubmitVoucherSignatureDto = z.output<
	typeof submitVoucherSignatureSchema
>;

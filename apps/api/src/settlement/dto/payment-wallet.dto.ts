/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { hexString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import {
	PAYMENT_WALLET_LIMITS,
	SIGNATURE_PATTERN,
	SIWE_MESSAGE_VERSION,
} from '../constants/payment-wallet.constants';
import type { PaymentWallet } from '../entities/payment-wallet.entity';
import { paymentWalletPurposeSchema } from '../enums/payment-wallet-purpose.enum';
import { sanctionsStatusSchema } from '../enums/sanctions-status.enum';
import { evmAddress } from './fields/evm.field';

const ADDRESS_EXAMPLE = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

const walletPurpose = paymentWalletPurposeSchema.meta({
	description:
		'funding: the customer wallet that deposits into the escrow and signs vouchers; payout: the host wallet that receives claims',
});

const walletPurposeRequestFields = z.strictObject({ purpose: walletPurpose });

export const walletPurposeRequestSchema = contract(
	'WalletPurposeRequest',
	walletPurposeRequestFields
);

export type WalletPurposeRequestDto = z.output<
	typeof walletPurposeRequestSchema
>;

export const paymentWalletPurposeParamsSchema = z.strictObject({
	purpose: paymentWalletPurposeSchema,
});

export type PaymentWalletPurposeParamsDto = z.output<
	typeof paymentWalletPurposeParamsSchema
>;

export const siweNonceSchema = contract(
	'SiweNonce',
	z.object({
		domain: z
			.string()
			.meta({ description: "The dashboard's host, the message domain" }),
		uri: z
			.string()
			.meta({ description: "The dashboard's URL, the message URI" }),
		chainId: z.int(),
		statement: z.string(),
		version: z.literal(SIWE_MESSAGE_VERSION),
		nonce: z.string().meta({
			description:
				'Single-use; bound to the organization and purpose, or to you for a recovery owner',
		}),
		issuedAt: z.iso.datetime(),
		expirationTime: z.iso.datetime().meta({
			description:
				'When the nonce expires; use it as the message expiration time',
		}),
	})
);

export type SiweNonceDto = z.input<typeof siweNonceSchema>;

const siweProofFields = z.strictObject({
	message: z.string().max(PAYMENT_WALLET_LIMITS.MESSAGE_MAX_LENGTH).meta({
		description:
			'The ERC-4361 message the wallet signed, built from the fields of a SIWE nonce',
	}),
	signature: hexString(SIGNATURE_PATTERN)
		.max(PAYMENT_WALLET_LIMITS.SIGNATURE_MAX_LENGTH)
		.meta({
			description:
				'Signature of the message; ERC-1271 and ERC-6492 smart wallet signatures are accepted',
		}),
});

export const siweProofSchema = contract('SiweProof', siweProofFields);

export type SiweProofDto = z.output<typeof siweProofSchema>;

export const linkPaymentWalletSchema = contract(
	'LinkPaymentWallet',
	walletPurposeRequestFields.extend(siweProofFields.shape)
);

export type LinkPaymentWalletDto = z.output<typeof linkPaymentWalletSchema>;

export const paymentWalletSchema = contract(
	'PaymentWallet',
	z.object({
		id: z.uuid(),
		purpose: walletPurpose,
		address: evmAddress.meta({ example: ADDRESS_EXAMPLE }),
		verifiedAt: z.iso.datetime(),
		sanctionsStatus: sanctionsStatusSchema,
		sanctionsCheckedAt: nullableTimestamp,
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type PaymentWalletDto = z.input<typeof paymentWalletSchema>;

export function toPaymentWalletDto(wallet: PaymentWallet): PaymentWalletDto {
	return {
		id: wallet.id,
		purpose: wallet.purpose,
		address: wallet.address,
		verifiedAt: wallet.verifiedAt.toISOString(),
		sanctionsStatus: wallet.sanctionsStatus,
		sanctionsCheckedAt: toIsoStringOrNull(wallet.sanctionsCheckedAt),
		createdAt: wallet.createdAt.toISOString(),
		updatedAt: wallet.updatedAt.toISOString(),
	};
}

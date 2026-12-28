/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SAFE_OPERATIONS,
	type SafeTransaction,
	type WalletFeePayee,
} from '@snapflow/contracts/safe';
import {
	decimalString,
	hexString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import type { Address, Hash } from 'viem';
import * as z from 'zod';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import {
	HEX_DATA_PATTERN,
	WALLET_TRANSACTION_LIMITS,
} from '../../constants/team-wallet.constants';
import type { WalletTransaction } from '../../entities/wallets/wallet-transaction.entity';
import { recoveryOwnerKindSchema } from '../../enums/wallets/recovery-owner-kind.enum';
import { walletTransactionStatusSchema } from '../../enums/wallets/wallet-transaction-status.enum';
import { evmAddress } from '../fields/evm.field';

const safeOperation = z.literal(SAFE_OPERATIONS).meta({
	description:
		'0: call; 1: delegate call, accepted only into MultiSendCallOnly v1.4.1',
});

const storedSafeOperation = z.int().pipe(safeOperation);

const calldata = hexString(HEX_DATA_PATTERN);

const hexData = calldata.max(WALLET_TRANSACTION_LIMITS.DATA_MAX_LENGTH);

const walletFee = decimalString.max(WALLET_TRANSACTION_LIMITS.FEE_MAX_DIGITS);

const walletCallFields = z.strictObject({
	to: evmAddress,
	data: hexData,
	operation: safeOperation,
});

export const signingPasskeyFields = z.strictObject({
	signingPasskeyId: z.uuid().optional().meta({
		description:
			'The passkey that signs; defaults to your oldest active key. It must be your active key on the team wallet',
	}),
});

export const walletCallSchema = contract(
	'WalletCall',
	walletCallFields.extend(signingPasskeyFields.shape)
);

export type WalletCallDto = z.output<typeof walletCallSchema>;

export const walletSignatureFields = z.strictObject({
	nonce: decimalString.meta({
		description: 'The Safe nonce the transaction was prepared with',
	}),
	signature: hexString(HEX_DATA_PATTERN)
		.max(WALLET_TRANSACTION_LIMITS.SIGNATURE_MAX_LENGTH)
		.meta({
			description:
				"The passkey's WebAuthn assertion over the safeTxHash challenge, ABI-encoded as (bytes authenticatorData, bytes clientDataFields, uint256[2] rs): what Safe's passkey signer verifies and protocol-kit's passkey signer produces",
		}),
	...signingPasskeyFields.shape,
});

export const walletFeeFields = z.strictObject({
	feeMicroUsd: walletFee.meta({
		description:
			"The USDC fee, in base units, the transaction was prepared and signed with; it ends the batch as a transfer to Snapflow's relayer",
	}),
});

export const submitWalletTransactionSchema = contract(
	'SubmitWalletTransaction',
	walletCallFields.extend(walletSignatureFields.shape)
);

export type SubmitWalletTransactionDto = z.output<
	typeof submitWalletTransactionSchema
>;

export const preparedWalletTransactionSchema = contract(
	'PreparedWalletTransaction',
	z.object({
		chainId: z.int(),
		safeAddress: evmAddress.meta({
			description: 'The Safe, the EIP-712 verifying contract',
		}),
		to: evmAddress.meta({ description: 'MultiSendCallOnly v1.4.1' }),
		value: decimalString,
		data: calldata.meta({
			description:
				'multiSend calldata: the call, or the calls of its batch, then the fee transfer; the sponsored activation transaction is the call alone',
		}),
		operation: storedSafeOperation,
		nonce: decimalString,
		safeTxHash: z.string().meta({
			description:
				"Safe.getTransactionHash of the transaction with zero refund fields; its 32 bytes are the passkey's WebAuthn challenge",
		}),
		feeMicroUsd: decimalString.meta({
			description:
				'The USDC fee, in base units, the batch pays the relayer: the estimated gas of the relayed transaction at the live gas price (L1 data fee included) and ETH price, plus the margin setting. The wallet must hold it on top of the USDC the call moves. Zero for the activation transaction that deploys the Safe, which Snapflow sponsors and which carries no fee transfer',
		}),
		feeToken: evmAddress.meta({
			description: 'The token the fee is paid in: USDC',
		}),
		feeRecipient: evmAddress.meta({
			description: "Snapflow's relayer, which the fee transfer pays",
		}),
	})
);

export type PreparedWalletTransactionDto = z.input<
	typeof preparedWalletTransactionSchema
>;

export function toPreparedWalletTransactionDto(
	chainId: number,
	safeAddress: Address,
	transaction: SafeTransaction,
	safeTxHash: Hash,
	fee: { feeMicroUsd: bigint; payee: WalletFeePayee }
): PreparedWalletTransactionDto {
	return {
		chainId,
		safeAddress,
		to: transaction.to,
		value: transaction.value.toString(),
		data: transaction.data,
		operation: transaction.operation,
		nonce: transaction.nonce.toString(),
		safeTxHash,
		feeMicroUsd: fee.feeMicroUsd.toString(),
		feeToken: fee.payee.usdc,
		feeRecipient: fee.payee.relayer,
	};
}

export const walletTransactionSchema = contract(
	'WalletTransaction',
	z.object({
		id: z.uuid(),
		safeTxHash: z.string(),
		nonce: decimalString,
		to: evmAddress,
		data: hexData,
		operation: storedSafeOperation,
		status: walletTransactionStatusSchema,
		submittedByUserId: z.uuid().nullable().meta({
			description: 'The team member who submitted it; null once deleted',
		}),
		transactionHash: z.string().nullable().meta({
			description: 'The operator transaction that carried it, once sent',
		}),
		feeMicroUsd: decimalString.meta({
			description:
				'The signed USDC fee, base units, the transaction pays the relayer if it succeeds',
		}),
		feePaidMicroUsd: decimalString.nullable().meta({
			description:
				'The USDC fee, base units, the wallet paid the relayer: the signed fee once the transaction succeeded, zero when it reverted, null until then',
		}),
		error: z.string().nullable(),
		recoveryOwnerKind: recoveryOwnerKindSchema.nullable().meta({
			description: 'Set when the transaction adds the recovery owner',
		}),
		createdAt: z.iso.datetime(),
		settledAt: nullableTimestamp,
	})
);

export type WalletTransactionDto = z.input<typeof walletTransactionSchema>;

export function toWalletTransactionDto(
	transaction: WalletTransaction
): WalletTransactionDto {
	return {
		id: transaction.id,
		safeTxHash: transaction.safeTxHash,
		nonce: transaction.safeNonce,
		to: transaction.to,
		data: transaction.data,
		operation: transaction.operation,
		status: transaction.status,
		submittedByUserId: transaction.submittedByUserId,
		transactionHash: transaction.transactionHash,
		feeMicroUsd: transaction.feeMicroUsd,
		feePaidMicroUsd: transaction.feePaidMicroUsd,
		error: transaction.error,
		recoveryOwnerKind: transaction.recoveryOwnerKind,
		createdAt: transaction.createdAt.toISOString(),
		settledAt: toIsoStringOrNull(transaction.settledAt),
	};
}

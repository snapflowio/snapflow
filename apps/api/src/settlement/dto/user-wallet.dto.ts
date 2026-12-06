/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { UserWallet } from '../entities/user-wallet.entity';
import {
	RecoveryOwnerKind,
	recoveryOwnerKindSchema,
} from '../enums/recovery-owner-kind.enum';
import { recoveryStatusSchema } from '../enums/recovery-status.enum';
import { evmAddress } from './fields/evm.field';
import { siweProofSchema } from './payment-wallet.dto';
import {
	walletFeeFields,
	walletSignatureFields,
} from './wallet-transaction.dto';

const RECOVERY_OWNER_MESSAGES = {
	ADDRESS_REQUIRED: 'Required for the phrase and wallet kinds',
	PASSKEY_REQUIRED: 'Required for the passkey kind',
	NOT_FOR_KIND: 'Not accepted for this kind',
} as const;

const recoveryOwnerKind = recoveryOwnerKindSchema.meta({
	description:
		'phrase: the address of a BIP-39 phrase generated in the browser (the phrase never reaches Snapflow); passkey: the Safe signer of another of your passkeys; wallet: a wallet you already have',
});

export const createUserWalletSchema = contract(
	'CreateUserWallet',
	z.strictObject({
		passkeyId: z.uuid().optional().meta({
			description:
				'The P-256 passkey that will own the wallet; defaults to your first one',
		}),
	})
);

export type CreateUserWalletDto = z.output<typeof createUserWalletSchema>;

export const userWalletSchema = contract(
	'UserWallet',
	z.object({
		id: z.uuid(),
		chainId: z.int(),
		passkeyId: z.uuid().nullable().meta({
			description:
				'The passkey whose signer owns the Safe; null once that passkey was deleted',
		}),
		signerAddress: evmAddress.meta({
			description:
				"The passkey's Safe signer (SafeWebAuthnSignerFactory.getSigner), the Safe's owner",
		}),
		safeAddress: evmAddress.meta({
			description:
				'The Safe account; it receives funds before it is deployed, which happens with its first transaction',
		}),
		deployed: z.boolean(),
		deployedAt: nullableTimestamp,
		recoveryStatus: recoveryStatusSchema.meta({
			description:
				'Outgoing USDC transfers are refused until a recovery owner is active',
		}),
		recoveryOwnerAddress: evmAddress.nullable(),
		recoveryOwnerKind: recoveryOwnerKind.nullable(),
		createdAt: z.iso.datetime(),
	})
);

export type UserWalletDto = z.input<typeof userWalletSchema>;

export function toUserWalletDto(wallet: UserWallet): UserWalletDto {
	return {
		id: wallet.id,
		chainId: wallet.chainId,
		passkeyId: wallet.passkeyId,
		signerAddress: wallet.signerAddress,
		safeAddress: wallet.safeAddress,
		deployed: wallet.deployedAt !== null,
		deployedAt: toIsoStringOrNull(wallet.deployedAt),
		recoveryStatus: wallet.recoveryStatus,
		recoveryOwnerAddress: wallet.recoveryOwnerAddress,
		recoveryOwnerKind: wallet.recoveryOwnerKind,
		createdAt: wallet.createdAt.toISOString(),
	};
}

const recoveryOwnerFields = z.strictObject({
	kind: recoveryOwnerKind,
	address: evmAddress.optional().meta({
		description: 'The owner address, for the phrase and wallet kinds',
	}),
	passkeyId: z.uuid().optional().meta({
		description:
			'Your other P-256 passkey whose Safe signer becomes the owner, for the passkey kind',
	}),
});

type RecoveryOwnerFields = z.output<typeof recoveryOwnerFields>;

const recoveryOwnerCheck = z.superRefine<RecoveryOwnerFields>(
	(owner, context) => {
		const passkey = owner.kind === RecoveryOwnerKind.PASSKEY;
		const required = passkey ? 'passkeyId' : 'address';
		const rejected = passkey ? 'address' : 'passkeyId';
		if (owner[required] === undefined) {
			context.addIssue({
				code: 'custom',
				path: [required],
				message: passkey
					? RECOVERY_OWNER_MESSAGES.PASSKEY_REQUIRED
					: RECOVERY_OWNER_MESSAGES.ADDRESS_REQUIRED,
			});
		}
		if (owner[rejected] !== undefined) {
			context.addIssue({
				code: 'custom',
				path: [rejected],
				message: RECOVERY_OWNER_MESSAGES.NOT_FOR_KIND,
			});
		}
	}
);

export const recoveryOwnerSchema = contract(
	'RecoveryOwner',
	recoveryOwnerFields.check(recoveryOwnerCheck)
);

export type RecoveryOwnerDto = z.output<typeof recoveryOwnerSchema>;

const submitRecoveryOwnerFields = recoveryOwnerFields
	.extend(walletSignatureFields.shape)
	.extend(walletFeeFields.shape)
	.extend({
		ownerProof: siweProofSchema.optional().meta({
			description:
				'For the wallet kind: the existing wallet signs a Sign-In With Ethereum message built from POST /user-wallet/recovery-owner/siwe-nonce, proving you control it',
		}),
	});

export const submitRecoveryOwnerSchema = contract(
	'SubmitRecoveryOwner',
	submitRecoveryOwnerFields.check(
		recoveryOwnerCheck,
		z.superRefine<z.output<typeof submitRecoveryOwnerFields>>(
			(input, context) => {
				if (
					input.kind === RecoveryOwnerKind.WALLET ||
					input.ownerProof === undefined
				) {
					return;
				}
				context.addIssue({
					code: 'custom',
					path: ['ownerProof'],
					message: RECOVERY_OWNER_MESSAGES.NOT_FOR_KIND,
				});
			}
		)
	)
);

export type SubmitRecoveryOwnerDto = z.output<typeof submitRecoveryOwnerSchema>;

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
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import type { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { TeamWalletOwner } from '../../entities/wallets/team-wallet-owner.entity';
import {
	RecoveryOwnerKind,
	recoveryOwnerKindSchema,
} from '../../enums/wallets/recovery-owner-kind.enum';
import { recoveryStatusSchema } from '../../enums/wallets/recovery-status.enum';
import {
	TeamWalletOwnerStatus,
	teamWalletOwnerStatusSchema,
} from '../../enums/wallets/team-wallet-owner-status.enum';
import { evmAddress } from '../fields/evm.field';
import { siweProofSchema } from './payment-wallet.dto';
import {
	signingPasskeyFields,
	walletFeeFields,
	walletSignatureFields,
} from './wallet-transaction.dto';

const NOT_FOR_KIND = 'Not accepted for this kind';

const recoveryOwnerKind = recoveryOwnerKindSchema.meta({
	description:
		'phrase: the address of a BIP-39 phrase generated in the browser (the phrase never reaches Snapflow); wallet: a wallet the team already has',
});

const passkeyChoice = z.strictObject({
	passkeyId: z.uuid().optional().meta({
		description:
			'The P-256 passkey whose Safe signer becomes the key; defaults to your first one',
	}),
});

export const requestTeamWalletOwnerSchema = contract(
	'RequestTeamWalletOwner',
	passkeyChoice
);

export type RequestTeamWalletOwnerDto = z.output<
	typeof requestTeamWalletOwnerSchema
>;

export const teamWalletOwnerSchema = contract(
	'TeamWalletOwner',
	z.object({
		id: z.uuid(),
		userId: z.uuid().nullable().meta({
			description: 'The team member the key belongs to; null once deleted',
		}),
		passkeyId: z.uuid().nullable().meta({
			description:
				'The passkey whose Safe signer is the key; null once that passkey was deleted',
		}),
		signerAddress: evmAddress.meta({
			description:
				"The passkey's Safe signer (SafeWebAuthnSignerFactory.getSigner), a Safe owner once active",
		}),
		status: teamWalletOwnerStatusSchema.meta({
			description:
				'pending_add: requested, waiting for a team admin to add it; active: owns the Safe; pending_removal: its member left the team or it was revoked, Snapflow no longer relays its signatures and a team admin removes it; removed: no longer owns the Safe',
		}),
		mine: z.boolean().meta({ description: 'Whether the key is yours' }),
		createdAt: z.iso.datetime(),
	})
);

export type TeamWalletOwnerDto = z.input<typeof teamWalletOwnerSchema>;

export function toTeamWalletOwnerDto(
	owner: TeamWalletOwner,
	userId: string
): TeamWalletOwnerDto {
	return {
		id: owner.id,
		userId: owner.userId,
		passkeyId: owner.passkeyId,
		signerAddress: owner.signerAddress,
		status: owner.status,
		mine: owner.userId === userId,
		createdAt: owner.createdAt.toISOString(),
	};
}

export const teamWalletSchema = contract(
	'TeamWallet',
	z.object({
		id: z.uuid(),
		chainId: z.int(),
		safeAddress: evmAddress.meta({
			description:
				"The team's Safe account and escrow customer; it receives funds before it is deployed, which happens with its first transaction",
		}),
		initialOwnerAddress: evmAddress.meta({
			description:
				'The key the Safe is deployed with; it signs the activation transaction',
		}),
		deployed: z.boolean(),
		deployedAt: nullableTimestamp,
		recoveryStatus: recoveryStatusSchema.meta({
			description:
				'Outgoing USDC transfers are refused until a recovery owner is active',
		}),
		recoveryOwnerAddress: evmAddress.nullable(),
		recoveryOwnerKind: recoveryOwnerKind.nullable(),
		owners: z.array(teamWalletOwnerSchema).meta({
			description: 'The team member keys, oldest first, removed ones excluded',
		}),
		keyRemovalRequired: z.boolean().meta({
			description:
				'A key of a member who left the team still owns the Safe; a team admin removes it',
		}),
		createdAt: z.iso.datetime(),
	})
);

export type TeamWalletDto = z.input<typeof teamWalletSchema>;

export function toTeamWalletDto(
	wallet: TeamWallet,
	owners: readonly TeamWalletOwner[],
	userId: string
): TeamWalletDto {
	const listed = owners.filter(
		({ status }) => status !== TeamWalletOwnerStatus.REMOVED
	);
	return {
		id: wallet.id,
		chainId: wallet.chainId,
		safeAddress: wallet.safeAddress,
		initialOwnerAddress: wallet.initialOwnerAddress,
		deployed: wallet.deployedAt !== null,
		deployedAt: toIsoStringOrNull(wallet.deployedAt),
		recoveryStatus: wallet.recoveryStatus,
		recoveryOwnerAddress: wallet.recoveryOwnerAddress,
		recoveryOwnerKind: wallet.recoveryOwnerKind,
		owners: listed.map((owner) => toTeamWalletOwnerDto(owner, userId)),
		keyRemovalRequired: listed.some(
			({ status }) => status === TeamWalletOwnerStatus.PENDING_REMOVAL
		),
		createdAt: wallet.createdAt.toISOString(),
	};
}

const recoveryOwnerFields = z.strictObject({
	kind: recoveryOwnerKind,
	address: evmAddress.meta({ description: 'The recovery owner address' }),
});

export const recoveryOwnerSchema = contract(
	'RecoveryOwner',
	recoveryOwnerFields.extend(signingPasskeyFields.shape)
);

export const prepareOwnerChangeSchema = contract(
	'PrepareTeamWalletOwnerChange',
	signingPasskeyFields
);

export type PrepareOwnerChangeDto = z.output<typeof prepareOwnerChangeSchema>;

export type RecoveryOwnerDto = z.output<typeof recoveryOwnerSchema>;

const submitRecoveryOwnerFields = recoveryOwnerFields
	.extend(walletSignatureFields.shape)
	.extend(walletFeeFields.shape)
	.extend({
		ownerProof: siweProofSchema.optional().meta({
			description:
				'For the wallet kind: the existing wallet signs a Sign-In With Ethereum message built from POST /team-wallet/recovery-owner/siwe-nonce, proving the team controls it',
		}),
	});

export const submitRecoveryOwnerSchema = contract(
	'SubmitRecoveryOwner',
	submitRecoveryOwnerFields.check(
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
					message: NOT_FOR_KIND,
				});
			}
		)
	)
);

export type SubmitRecoveryOwnerDto = z.output<typeof submitRecoveryOwnerSchema>;

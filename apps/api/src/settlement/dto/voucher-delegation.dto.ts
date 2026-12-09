/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	refillSignerBudget,
	signerBudgetCapacity,
} from '@snapflow/contracts/escrow';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { EscrowSigner } from '../entities/escrow-signer.entity';
import { escrowSignerStatusSchema } from '../enums/escrow-signer-status.enum';
import { escrowSignerStatus } from '../utils/delegated-signer/delegated-signer.util';
import { microUsd, secondsUntil } from '../utils/escrow/escrow-amount.util';
import { chainTimestamp } from '../utils/escrow/escrow-event-record.util';
import {
	signerBudgetOf,
	signerBudgetRemaining,
	storedSignerBudget,
} from '../utils/escrow/signer-budget.util';
import { escrowWindowsSchema } from './escrow.dto';
import { evmAddress } from './fields/evm.field';

const hourlyCap = decimalString.meta({
	description:
		'uint96, micro-USD per hour the key may authorize; its bucket holds at most SIGNER_BURST_HOURS (24) hours of it',
});

const spendCap = decimalString.meta({
	description:
		'uint128, micro-USD the key may authorize in total over its life; it can only be raised',
});

const signerScopeSchema = contract(
	'SignerScope',
	z.object({
		hourlyCap,
		spendCap,
		expiry: decimalString.meta({ description: 'uint64, unix seconds' }),
		host: evmAddress.meta({
			description: 'The only host the key may sign for; zero allows any host',
		}),
	})
);

export type SignerScopeDto = z.input<typeof signerScopeSchema>;

const escrowSignerGrantSchema = contract(
	'EscrowSignerGrant',
	z.object({
		signerAddress: evmAddress,
		hourlyCap: decimalString.meta({
			description: 'Micro-USD per hour the bucket refills at',
		}),
		available: decimalString.meta({
			description:
				'Micro-USD the key may still authorize now: the bucket level, which starts empty at the grant',
		}),
		capacity: decimalString.meta({
			description: 'Micro-USD the bucket holds at most at the current rate',
		}),
		pendingHourlyCap: decimalString.nullable().meta({
			description:
				'The lower hourly cap lowerSignerLimit scheduled, micro-USD; null when none is pending',
		}),
		pendingEffectiveAt: nullableTimestamp.meta({
			description:
				'When the pending lower hourly cap takes effect, on the escrow unfrozen clock',
		}),
		expiresAt: z.iso.datetime(),
		spendCap,
		spent: decimalString.meta({
			description: 'Micro-USD the escrow has paid through the key so far',
		}),
		spendRemaining: decimalString.meta({
			description:
				'Micro-USD of the total limit left: the spend cap minus what was spent',
		}),
		hostAddress: evmAddress.nullable().meta({
			description: 'The only host the key may sign for; null for any host',
		}),
		thawEndsAt: nullableTimestamp.meta({
			description:
				'When the thaw ends and the key may be revoked; Snapflow stops signing with a thawing key',
		}),
		thawEndsInSeconds: nullableInteger.meta({
			description:
				'Seconds until the thaw ends and the key may be revoked, on the escrow unfrozen clock; 0 once it ended, null when not thawing',
		}),
		revokedAt: nullableTimestamp,
		status: escrowSignerStatusSchema.meta({
			description:
				"Where the grant stands now on the escrow's clocks: active until it expires, thawing, revocable once the thaw ended, revoked or expired",
		}),
	})
);

type EscrowSignerGrantDto = z.input<typeof escrowSignerGrantSchema>;

export function toEscrowSignerGrantDto(
	grant: EscrowSigner,
	unfrozenNow: bigint,
	chainNow: Date
): EscrowSignerGrantDto {
	const budget = storedSignerBudget(
		refillSignerBudget(signerBudgetOf(grant), unfrozenNow)
	);
	const pending = budget.pendingEffectiveAt !== null;
	return {
		signerAddress: grant.signerAddress,
		hourlyCap: budget.hourlyCap,
		available: budget.available,
		capacity: signerBudgetCapacity(microUsd(budget.hourlyCap)).toString(),
		pendingHourlyCap: pending ? budget.pendingHourlyCap : null,
		pendingEffectiveAt: toIsoStringOrNull(budget.pendingEffectiveAt),
		expiresAt: grant.expiresAt.toISOString(),
		spendCap: grant.spendCap,
		spent: grant.spent,
		spendRemaining: signerBudgetRemaining(grant).toString(),
		hostAddress: grant.hostAddress,
		thawEndsAt: toIsoStringOrNull(grant.thawEndsAt),
		thawEndsInSeconds: secondsUntil(grant.thawEndsAt, unfrozenNow),
		revokedAt: toIsoStringOrNull(grant.revokedAt),
		status: escrowSignerStatus(grant, chainTimestamp(unfrozenNow), chainNow),
	};
}

export const voucherDelegationSchema = contract(
	'VoucherDelegation',
	z.object({
		chainId: z.int().meta({ description: 'EIP-155 chain id' }),
		escrowAddress: evmAddress,
		fundingWalletAddress: evmAddress.nullable(),
		windows: escrowWindowsSchema,
		delegatedSignerAddress: evmAddress.nullable().meta({
			description: "The funding wallet's delegated signer, once created",
		}),
		delegatedSigner: escrowSignerGrantSchema.nullable().meta({
			description:
				'The delegated signer as the escrow authorized it; null until authorizeSigner is indexed',
		}),
		hourlySpendMicroUsd: decimalString.meta({
			description:
				'What the running sandboxes cost per hour now, micro-USD; the suggested hourly cap adds headroom to it',
		}),
		suggestedSignerScope: signerScopeSchema.meta({
			description:
				'A scope that covers the running sandboxes with room to grow, consenting to the marketplace fee for any host',
		}),
		chainNowSeconds: decimalString.meta({
			description:
				"The chain's clock when this was served, unix seconds: what a signer scope's expiry counts from, since authorizeSigner checks it against block time",
		}),
	})
);

export type VoucherDelegationDto = z.input<typeof voucherDelegationSchema>;

export const delegatedSignerAuthorizationSchema = contract(
	'DelegatedSignerAuthorization',
	z.object({
		signerAddress: evmAddress,
		proofDeadline: decimalString.meta({
			description: 'uint256, unix seconds',
		}),
		proof: z.string().meta({
			description:
				"The signer key's EIP-191 consent to sign for the funding wallet until the deadline",
		}),
		suggestedScope: signerScopeSchema,
	})
);

export type DelegatedSignerAuthorizationDto = z.input<
	typeof delegatedSignerAuthorizationSchema
>;

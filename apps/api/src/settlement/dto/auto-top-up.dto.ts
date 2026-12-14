/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MAX_AUTO_TOP_UPS_PER_DAY,
	MIN_AUTO_TOP_UPS_PER_DAY,
} from '@snapflow/contracts/escrow';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import type { Address } from 'viem';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { EscrowAutoTopUp } from '../entities/escrow-auto-top-up.entity';
import { autoTopUpFailureSchema } from '../enums/auto-top-up-failure.enum';
import {
	AutoTopUpStatus,
	autoTopUpStatusSchema,
} from '../enums/auto-top-up-status.enum';
import type {
	AutoTopUpsState,
	PayerAutoTopUpState,
} from '../queries/auto-top-up-state.query';
import {
	autoTopUpTimesPerDay,
	nextTopUpAt,
} from '../utils/auto-top-up/auto-top-up.util';
import { evmAddress } from './fields/evm.field';

const autoTopUpTermsSchema = contract(
	'AutoTopUpTerms',
	z.object({
		amount: decimalString.meta({
			description:
				"setAutoTopUp's amount: the most each top-up pulls from the payer's allowance, micro-USD; the relay fee comes out of it, and the deposit shrinks to the escrow deposit room (maxDepositOf) when less is left",
		}),
		threshold: decimalString.meta({
			description:
				"setAutoTopUp's threshold: the team wallet's escrow balance (free plus pending) below which a top-up may run, micro-USD",
		}),
		maxRelayFee: decimalString.meta({
			description:
				"setAutoTopUp's maxRelayFee: the most one top-up may pay the relayer for its gas, micro-USD; below amount and at most the router's MAX_RELAY_FEE",
		}),
		minInterval: z.int().meta({
			description:
				"setAutoTopUp's minInterval: shortest gap between two top-ups from this payer, seconds",
		}),
		timesPerDay: z
			.int()
			.min(MIN_AUTO_TOP_UPS_PER_DAY)
			.max(MAX_AUTO_TOP_UPS_PER_DAY)
			.meta({
				description:
					'Most top-ups a day the gap allows: floor(86400 / minInterval), at least one',
			}),
	})
);

export type AutoTopUpTermsDto = z.input<typeof autoTopUpTermsSchema>;

function toAutoTopUpTermsDto(limits: EscrowAutoTopUp): AutoTopUpTermsDto {
	return {
		amount: limits.amountMicroUsd,
		threshold: limits.thresholdMicroUsd,
		maxRelayFee: limits.maxRelayFeeMicroUsd,
		minInterval: limits.minIntervalSeconds,
		timesPerDay: autoTopUpTimesPerDay(limits.minIntervalSeconds),
	};
}

export const autoTopUpSchema = contract(
	'AutoTopUp',
	z.object({
		payerAddress: evmAddress.meta({
			description:
				'The wallet each top-up pulls USDC from: the team wallet itself or an external wallet that approved the deposit router',
		}),
		payerIsTeamWallet: z.boolean().meta({
			description: 'Whether the payer is the team wallet itself',
		}),
		status: autoTopUpStatusSchema.meta({
			description:
				'off: the payer has no limits for the team wallet on the active deposit router; not_enabled: the payer set limits but the organization has not turned this payer on; on: Snapflow tops up within them; paused: the organization paused this payer after its limits were set; failing: the last attempt failed for the reason in failure',
		}),
		terms: autoTopUpTermsSchema.nullable().meta({
			description:
				'The limits the payer set for the team wallet on the active deposit router with setAutoTopUp(customer, amount, threshold, maxRelayFee, minInterval), as indexed from AutoTopUpSet; the only copy of the terms',
		}),
		previousTerms: autoTopUpTermsSchema.nullable().meta({
			description:
				'When terms is null: the newest limits the payer set for the team wallet on an earlier deposit router, to set up again on the active one',
		}),
		enabledByUserId: z.uuid().nullable().meta({
			description: 'The member who last turned this payer on',
		}),
		lastTopUpAt: nullableTimestamp,
		nextTopUpAt: nullableTimestamp.meta({
			description: 'Earliest the next top-up from this payer may run',
		}),
		pausedAt: nullableTimestamp.meta({
			description: 'When the organization paused this payer',
		}),
		lastAttemptAt: nullableTimestamp,
		lastTransactionHash: z.string().nullable(),
		lastFailedAt: nullableTimestamp,
		failure: autoTopUpFailureSchema.nullable().meta({
			description: 'Why the last attempt failed while status is failing',
		}),
	})
);

export type AutoTopUpDto = z.input<typeof autoTopUpSchema>;

export const autoTopUpsSchema = contract(
	'AutoTopUps',
	z.object({
		walletAddress: evmAddress.nullable().meta({
			description:
				'The team wallet every top-up deposits for (the router customer); null before the organization has a team wallet',
		}),
		defaultTerms: autoTopUpTermsSchema.meta({
			description: 'Suggested limits for a first setup',
		}),
		items: z.array(autoTopUpSchema).meta({
			description:
				'One entry per payer that set limits for the team wallet, was turned on by the organization, or set limits on an earlier deposit router',
		}),
	})
);

export type AutoTopUpsDto = z.input<typeof autoTopUpsSchema>;

export function toAutoTopUpDto(
	state: PayerAutoTopUpState,
	walletAddress: Address | null
): AutoTopUpDto {
	const { payerAddress, operation, limits, previousLimits, status } = state;
	const failing = status === AutoTopUpStatus.FAILING;
	return {
		payerAddress,
		payerIsTeamWallet: walletAddress === payerAddress,
		status,
		terms: limits && toAutoTopUpTermsDto(limits),
		previousTerms: previousLimits && toAutoTopUpTermsDto(previousLimits),
		enabledByUserId: operation?.enabledByUserId ?? null,
		lastTopUpAt: toIsoStringOrNull(limits?.lastTopUpAt),
		nextTopUpAt: limits ? toIsoStringOrNull(nextTopUpAt(limits)) : null,
		pausedAt:
			status === AutoTopUpStatus.PAUSED
				? toIsoStringOrNull(operation?.pausedAt)
				: null,
		lastAttemptAt: toIsoStringOrNull(operation?.lastAttemptAt),
		lastTransactionHash: operation?.lastTransactionHash ?? null,
		lastFailedAt: failing ? toIsoStringOrNull(operation?.lastFailedAt) : null,
		failure: failing ? (operation?.failure ?? null) : null,
	};
}

export function toAutoTopUpsDto(
	state: AutoTopUpsState,
	defaultTerms: AutoTopUpTermsDto
): AutoTopUpsDto {
	return {
		walletAddress: state.walletAddress,
		defaultTerms,
		items: state.items.map((item) => toAutoTopUpDto(item, state.walletAddress)),
	};
}

export const updateAutoTopUpSchema = contract(
	'UpdateAutoTopUp',
	z.strictObject({
		paused: z.boolean().meta({
			description:
				'false turns the payer on and records the caller as the member who enabled it; true pauses its top-ups without a wallet transaction. Setting new limits on chain also resumes a paused payer',
		}),
	})
);

export type UpdateAutoTopUpDto = z.output<typeof updateAutoTopUpSchema>;

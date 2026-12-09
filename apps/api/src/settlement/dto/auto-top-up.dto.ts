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
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { EscrowAutoTopUp } from '../entities/escrow-auto-top-up.entity';
import { autoTopUpFailureSchema } from '../enums/auto-top-up-failure.enum';
import {
	AutoTopUpStatus,
	autoTopUpStatusSchema,
} from '../enums/auto-top-up-status.enum';
import type { AutoTopUpState } from '../queries/auto-top-up-state.query';
import {
	autoTopUpTimesPerDay,
	nextTopUpAt,
} from '../utils/auto-top-up/auto-top-up.util';

const autoTopUpTermsSchema = contract(
	'AutoTopUpTerms',
	z.object({
		amount: decimalString.meta({
			description:
				"setAutoTopUp's amount: what each top-up pulls from the allowance, micro-USD; the relay fee comes out of it",
		}),
		threshold: decimalString.meta({
			description:
				"setAutoTopUp's threshold: the escrow balance (free plus pending) below which a top-up may run, micro-USD",
		}),
		maxRelayFee: decimalString.meta({
			description:
				"setAutoTopUp's maxRelayFee: the most one top-up may pay the relayer for its gas, micro-USD; below amount and at most the router's MAX_RELAY_FEE",
		}),
		minInterval: z.int().meta({
			description:
				"setAutoTopUp's minInterval: shortest gap between two top-ups, seconds",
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
		status: autoTopUpStatusSchema.meta({
			description:
				'off: the funding wallet has no limits on the active deposit router; on: Snapflow tops up within them; paused: the organization paused it after setting them; failing: the last attempt failed for the reason in failure',
		}),
		terms: autoTopUpTermsSchema.nullable().meta({
			description:
				'The limits the funding wallet set on the active deposit router, as indexed from AutoTopUpSet; the only copy of the terms',
		}),
		previousTerms: autoTopUpTermsSchema.nullable().meta({
			description:
				'When terms is null: the newest limits the funding wallet set on an earlier deposit router, to set up again on the active one',
		}),
		defaultTerms: autoTopUpTermsSchema.meta({
			description: 'Suggested limits for a first setup',
		}),
		lastTopUpAt: nullableTimestamp,
		nextTopUpAt: nullableTimestamp.meta({
			description: 'Earliest the next top-up may run',
		}),
		pausedAt: nullableTimestamp.meta({
			description: 'When the organization paused auto top-up',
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

export function toAutoTopUpDto(
	state: AutoTopUpState,
	defaultTerms: AutoTopUpTermsDto
): AutoTopUpDto {
	const { operation, limits, previousLimits, status } = state;
	const failing = status === AutoTopUpStatus.FAILING;
	return {
		status,
		terms: limits && toAutoTopUpTermsDto(limits),
		previousTerms: previousLimits && toAutoTopUpTermsDto(previousLimits),
		defaultTerms,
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

export const updateAutoTopUpSchema = contract(
	'UpdateAutoTopUp',
	z.strictObject({
		paused: z.boolean().meta({
			description:
				'true pauses top-ups without a wallet transaction; false resumes them. Setting new limits on chain also resumes',
		}),
	})
);

export type UpdateAutoTopUpDto = z.output<typeof updateAutoTopUpSchema>;

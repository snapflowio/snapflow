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
import { autoSweepFailureSchema } from '../../enums/auto-sweep/auto-sweep-failure.enum';

const autoSweepTermsSchema = contract(
	'AutoSweepTerms',
	z.object({
		reserve: decimalString.meta({
			description:
				"setAutoSweep's reserve: USDC the team wallet keeps for its own wallet fees, micro-USD",
		}),
		minAmount: decimalString.meta({
			description:
				"setAutoSweep's minAmount: the smallest amount above the reserve a sweep moves, micro-USD",
		}),
		maxRelayFee: decimalString.meta({
			description:
				"setAutoSweep's maxRelayFee: the most one sweep may pay the relayer for its gas, micro-USD",
		}),
	})
);

export const autoSweepSchema = contract(
	'AutoSweep',
	z.object({
		enabled: z.boolean().meta({
			description:
				'Whether the team wallet set auto sweep on the active deposit router, as indexed from AutoSweepSet and AutoSweepDisabled',
		}),
		terms: autoSweepTermsSchema.nullable().meta({
			description: 'The terms while enabled',
		}),
		walletBalanceMicroUsd: decimalString.meta({
			description: 'USDC held by the team wallet itself, outside the escrow',
		}),
		movingMicroUsd: decimalString.meta({
			description:
				'USDC above the reserve that the deposit router may pull (sweepableOf), capped at the escrow deposit room (maxDepositOf), once it reaches minAmount, micro-USD: the amount moving to the balance. 0 while auto sweep is off or the amount is below minAmount',
		}),
		lastSweptAt: nullableTimestamp.meta({
			description: 'Block time of the last indexed sweep',
		}),
		lastAttemptAt: nullableTimestamp,
		lastTransactionHash: z.string().nullable(),
		failure: autoSweepFailureSchema.nullable().meta({
			description: 'Why the last attempt failed; null after a sweep was sent',
		}),
	})
);

export type AutoSweepDto = z.input<typeof autoSweepSchema>;

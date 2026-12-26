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
	positiveDecimalString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { ADMIN_NOTE_MAX_LENGTH } from '../../constants/earnings.constants';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	EarningsReductionReason,
	earningsReductionReasonSchema,
} from '../../enums/earnings/earnings-reduction-reason.enum';
import type { HostReductionResult } from '../../services/earnings/earnings-reduction.service';
import { evmAddress } from '../fields/evm.field';

export const createEarningsReductionSchema = contract(
	'CreateEarningsReduction',
	z
		.strictObject({
			hostAddress: evmAddress.meta({
				description: 'Host key whose earnings are reduced',
			}),
			amountMicroUsd: positiveDecimalString.meta({
				description:
					'Amount to take back, micro-USD; what locked earnings cannot cover is netted from later postings, except for a sanctions block, which only takes what is locked',
			}),
			reason: earningsReductionReasonSchema,
			chargeIds: z.array(z.uuid()).optional(),
			sanctionsCaseId: z.uuid().optional().meta({
				description:
					"Required for a sanctions block and only allowed for it: the sanctions case that holds the blocked property of the host's organization",
			}),
			note: z.string().trim().min(1).max(ADMIN_NOTE_MAX_LENGTH),
		})
		.refine(
			({ reason, sanctionsCaseId }) =>
				(reason === EarningsReductionReason.SANCTIONS_BLOCK) ===
				(sanctionsCaseId !== undefined),
			{
				message:
					'A sanctions block names its sanctions case; other reasons name none',
				path: ['sanctionsCaseId'],
			}
		)
);

export type CreateEarningsReductionDto = z.output<
	typeof createEarningsReductionSchema
>;

export const earningsReductionResultSchema = contract(
	'EarningsReductionResult',
	z.object({
		reductionId: z.uuid().nullable().meta({
			description:
				'The reduceLocked call queued for the poster wallet; null when nothing was locked',
		}),
		reducedLockedMicroUsd: decimalString.meta({
			description:
				'Queued to be taken from locked earnings on chain; if less is still locked when it is sent, the contract takes what is there and the rest is netted like the offset',
		}),
		offsetId: z.uuid().nullable(),
		offsetMicroUsd: decimalString.meta({
			description: "Netted from the host's next postings within 30 days",
		}),
	})
);

export type EarningsReductionResultDto = z.input<
	typeof earningsReductionResultSchema
>;

export function toEarningsReductionResultDto({
	reduction,
	offset,
}: HostReductionResult): EarningsReductionResultDto {
	return {
		reductionId: reduction?.id ?? null,
		reducedLockedMicroUsd: reduction?.amountMicroUsd ?? ZERO_MICRO_USD,
		offsetId: offset?.id ?? null,
		offsetMicroUsd: offset?.amountMicroUsd ?? ZERO_MICRO_USD,
	};
}

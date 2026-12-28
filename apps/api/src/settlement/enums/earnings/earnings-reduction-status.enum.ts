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

export const EarningsReductionStatus = {
	QUEUED: 'queued',
	SETTLED: 'settled',
	CARRIED_OVER: 'carried_over',
} as const;

export type EarningsReductionStatus =
	(typeof EarningsReductionStatus)[keyof typeof EarningsReductionStatus];

export const earningsReductionStatusSchema = contract(
	'EarningsReductionStatus',
	z.enum(EarningsReductionStatus).meta({
		description:
			'queued: waiting to be taken from locked earnings on chain; settled: the chain took what was still locked; carried_over: nothing was locked, the whole amount is netted from later postings',
	})
);

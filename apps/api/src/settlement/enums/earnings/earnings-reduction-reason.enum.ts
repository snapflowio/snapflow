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

export const EarningsReductionReason = {
	FAILED_SUPPLY: 'failed_supply',
	FRAUD: 'fraud',
	PAYMENT_REVERSED: 'payment_reversed',
	METERING_ERROR: 'metering_error',
	SANCTIONS_BLOCK: 'sanctions_block',
} as const;

export type EarningsReductionReason =
	(typeof EarningsReductionReason)[keyof typeof EarningsReductionReason];

export const earningsReductionReasonSchema = contract(
	'EarningsReductionReason',
	z.enum(EarningsReductionReason)
);

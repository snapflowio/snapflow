/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MAXIMUM_CONCURRENT_SANDBOXES,
	MINIMUM_CONCURRENT_SANDBOXES,
} from '@snapflow/schemas/billing/constants/api-key-budget.constants';
import { positiveDecimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MARKETPLACE_MONEY_PRECISION } from '../../marketplace/constants/marketplace.constants';
import { FUNDING_POLICY } from '../constants/funding.constants';

const budgetLimitShape = {
	computeSpendLimitMicroUsd: positiveDecimalString
		.max(MARKETPLACE_MONEY_PRECISION)
		.nullable()
		.meta({
			description: `Most compute the sandboxes the key created may be charged over the last ${FUNDING_POLICY.apiKeyBudgetWindowDays} days, micro-USD; null for no limit. Compute is what a sandbox costs while it runs; the disk of stopped sandboxes is billed to the organization and does not count`,
		}),
	maxConcurrentSandboxes: z
		.int()
		.min(MINIMUM_CONCURRENT_SANDBOXES)
		.max(MAXIMUM_CONCURRENT_SANDBOXES)
		.nullable()
		.meta({
			description:
				'Most sandboxes the key created may run at once; null for no limit',
		}),
};

export const apiKeyBudgetSchema = contract(
	'ApiKeyBudget',
	z.object({
		apiKeyId: z.uuid(),
		...budgetLimitShape,
		computeSpendMicroUsd: z.string().meta({
			description: `What the sandboxes the key created were charged for running over the last ${FUNDING_POLICY.apiKeyBudgetWindowDays} days, micro-USD: billed compute plus the live accrual of the sandboxes running now. Stopped sandbox disk is billed to the organization and is not included`,
		}),
		remainingMicroUsd: z.string().nullable().meta({
			description:
				'What compute the key may still spend before its limit, micro-USD; null for no limit',
		}),
		computeBurnMicroUsdPerHour: z.string().meta({
			description:
				'What the running sandboxes the key created cost per hour right now, micro-USD; stopped sandboxes are not included',
		}),
		runningSandboxes: z
			.int()
			.meta({ description: 'Sandboxes the key created that run now' }),
		exhausted: z.boolean().meta({
			description:
				'Whether the key is at its budget: new starts answer 402, and once its remaining compute budget would not cover its running burn until the next check plus the stop margin, its running sandboxes stop',
		}),
	})
);

export type ApiKeyBudgetDto = z.input<typeof apiKeyBudgetSchema>;

export const updateApiKeyBudgetSchema = contract(
	'UpdateApiKeyBudget',
	z.strictObject(budgetLimitShape)
);

export type UpdateApiKeyBudgetDto = z.output<typeof updateApiKeyBudgetSchema>;

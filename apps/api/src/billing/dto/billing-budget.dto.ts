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
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { MARKETPLACE_MONEY_PRECISION } from '../../marketplace/constants/marketplace.constants';
import {
	BillingBudgetMode,
	DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
	MINIMUM_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
} from '../constants/billing.constants';
import type { BillingBudget } from '../entities/billing-budget.entity';

export const billingBudgetSchema = contract(
	'BillingBudget',
	z.object({
		resourceVersion: z.int(),
		monthlyLimitMicroUsd: z.string().optional(),
		mode: z.enum(BillingBudgetMode),
		warningThresholdBasisPoints: z.int(),
		updatedAt: z.iso.datetime().optional(),
	})
);

export type BillingBudgetDto = z.input<typeof billingBudgetSchema>;

export function toBillingBudgetDto(budget: BillingBudget): BillingBudgetDto {
	return {
		resourceVersion: budget.resourceVersion,
		monthlyLimitMicroUsd: budget.monthlyLimitMicroUsd,
		mode: budget.mode,
		warningThresholdBasisPoints: budget.warningThresholdBasisPoints,
		updatedAt: budget.updatedAt.toISOString(),
	};
}

export const updateBillingBudgetSchema = contract(
	'UpdateBillingBudget',
	z.strictObject({
		monthlyLimitMicroUsd: decimalString.max(MARKETPLACE_MONEY_PRECISION),
		mode: z.enum(BillingBudgetMode),
		warningThresholdBasisPoints: z
			.int()
			.min(MINIMUM_BUDGET_WARNING_THRESHOLD_BASIS_POINTS)
			.max(BASIS_POINTS_SCALE)
			.default(DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS),
	})
);

export type UpdateBillingBudgetDto = z.output<typeof updateBillingBudgetSchema>;

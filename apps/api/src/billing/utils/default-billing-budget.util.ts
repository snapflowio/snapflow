/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MICRO_USD_PER_USD } from '../../common/constants/money.constants';
import {
	DEFAULT_BUDGET_MODE,
	DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
} from '../constants/billing.constants';
import { UNSAVED_BUDGET_VERSION } from '../constants/billing-admission.constants';
import { BillingBudget } from '../entities/billing-budget.entity';
import { BillingBudgetVersion } from '../entities/billing-budget-version.entity';

interface DefaultBillingBudget {
	organizationId: string;
	createdBy: string;
	monthlyLimitUsd: number;
	createdAt: Date;
}

export function recordBillingBudgetVersion(
	manager: EntityManager,
	budget: BillingBudget
): void {
	manager.persist(
		manager.create(BillingBudgetVersion, {
			organizationId: budget.organizationId,
			resourceVersion: budget.resourceVersion,
			monthlyLimitMicroUsd: budget.monthlyLimitMicroUsd,
			mode: budget.mode,
			warningThresholdBasisPoints: budget.warningThresholdBasisPoints,
			updatedBy: budget.updatedBy,
			updatedAt: budget.updatedAt,
		})
	);
}

export function createDefaultBillingBudget(
	manager: EntityManager,
	{
		organizationId,
		createdBy,
		monthlyLimitUsd,
		createdAt,
	}: DefaultBillingBudget
): void {
	const budget = manager.create(BillingBudget, {
		organizationId,
		resourceVersion: UNSAVED_BUDGET_VERSION + 1,
		monthlyLimitMicroUsd: (
			BigInt(monthlyLimitUsd) * MICRO_USD_PER_USD
		).toString(),
		mode: DEFAULT_BUDGET_MODE,
		warningThresholdBasisPoints: DEFAULT_BUDGET_WARNING_THRESHOLD_BASIS_POINTS,
		updatedBy: createdBy,
		updatedAt: createdAt,
	});
	manager.persist(budget);
	recordBillingBudgetVersion(manager, budget);
}

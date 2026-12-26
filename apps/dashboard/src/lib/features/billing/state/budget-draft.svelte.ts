/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingBudget, UpdateBillingBudget } from '@snapflow/api-client';
import {
	BASIS_POINTS_PER_PERCENT,
	MAXIMUM_PERCENT_FRACTION_DIGITS,
	PERCENT_SCALE,
	parsePercentBasisPoints,
} from '#lib/utils/format.ts';
import { formatMicroUsdAmount, usdInputToMicroUsd } from '#lib/utils/usd.ts';

export type BudgetMode = UpdateBillingBudget['mode'];

const MINIMUM_WARNING_BASIS_POINTS = BASIS_POINTS_PER_PERCENT;

const BUDGET_MONTHLY_ERROR =
	'Enter the limit as a dollar amount, like 50 or 12.50.';
const BUDGET_WARNING_ERROR = `Enter a percent from ${MINIMUM_WARNING_BASIS_POINTS / BASIS_POINTS_PER_PERCENT} to ${PERCENT_SCALE}, with at most ${MAXIMUM_PERCENT_FRACTION_DIGITS} decimals.`;

interface BudgetErrors {
	monthly: string | null;
	warning: string | null;
}

interface BudgetValues {
	monthly: string;
	mode: BudgetMode;
	warning: string;
}

function microUsdInput(microUsd: string | undefined): string {
	return microUsd === undefined ? '' : formatMicroUsdAmount(microUsd);
}

function budgetValues(budget: BillingBudget): BudgetValues {
	return {
		monthly: microUsdInput(budget.monthlyLimitMicroUsd),
		mode: budget.mode,
		warning: String(
			budget.warningThresholdBasisPoints / BASIS_POINTS_PER_PERCENT
		),
	};
}

export class BudgetDraft {
	readonly #budget: () => BillingBudget;
	readonly baseline: BudgetValues;
	monthly: string;
	mode: BudgetMode;
	warning: string;
	readonly dirty: boolean;
	readonly errors: BudgetErrors;

	constructor(budget: () => BillingBudget) {
		this.#budget = budget;
		this.baseline = $derived(budgetValues(budget()));
		this.monthly = $derived(this.baseline.monthly);
		this.mode = $derived(this.baseline.mode);
		this.warning = $derived(this.baseline.warning);
		this.dirty = $derived(
			this.monthly !== this.baseline.monthly ||
				this.mode !== this.baseline.mode ||
				this.warning !== this.baseline.warning
		);
		this.errors = $derived({
			monthly: usdInputToMicroUsd(this.monthly) ? null : BUDGET_MONTHLY_ERROR,
			warning: this.warningBasisPoints() === null ? BUDGET_WARNING_ERROR : null,
		});
	}

	get resourceVersion(): number {
		return this.#budget().resourceVersion;
	}

	discard = (): void => {
		this.monthly = this.baseline.monthly;
		this.mode = this.baseline.mode;
		this.warning = this.baseline.warning;
	};

	warningBasisPoints(): number | null {
		return parsePercentBasisPoints(this.warning, MINIMUM_WARNING_BASIS_POINTS);
	}

	body(): UpdateBillingBudget | null {
		const monthlyLimitMicroUsd = usdInputToMicroUsd(this.monthly);
		const warningThresholdBasisPoints = this.warningBasisPoints();
		if (!monthlyLimitMicroUsd || warningThresholdBasisPoints === null)
			return null;
		return {
			monthlyLimitMicroUsd,
			mode: this.mode,
			warningThresholdBasisPoints,
		};
	}
}

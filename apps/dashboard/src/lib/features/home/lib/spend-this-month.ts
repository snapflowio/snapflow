/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingMoneyBreakdown } from '@snapflow/api-client';
import { formatBasisPointsPercent } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

const FACT_SEPARATOR = ' · ';
const NO_BUDGET = 'No budget set';
const NO_SPEND = 'No spend yet this month';

function budgetFact(month: BillingMoneyBreakdown): string {
	if (month.limitMicroUsd === undefined) return NO_BUDGET;
	const basisPoints = month.utilizationBasisPoints ?? 0;
	return `${formatBasisPointsPercent(basisPoints)} of ${formatUsd(month.limitMicroUsd)} budget`;
}

function forecastFact(month: BillingMoneyBreakdown, spent: boolean): string {
	return spent ? `Forecast ${formatUsd(month.forecastMicroUsd)}` : NO_SPEND;
}

export function spendThisMonthCaption(
	month: BillingMoneyBreakdown,
	spent: boolean
): string {
	return [forecastFact(month, spent), budgetFact(month)].join(FACT_SEPARATOR);
}

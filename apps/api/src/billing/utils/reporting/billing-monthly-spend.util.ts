/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	BillingMonthlyCostDto,
	BillingMonthlySpendDto,
} from '../../dto/billing-monthly-spend.dto';

const MONTH_KEY_LENGTH = 'YYYY-MM'.length;
const FIRST_DAY_OF_MONTH = 1;
const NO_SPEND = '0';

function utcMonthStart(at: Date, monthsBack: number): Date {
	return new Date(
		Date.UTC(
			at.getUTCFullYear(),
			at.getUTCMonth() - monthsBack,
			FIRST_DAY_OF_MONTH
		)
	);
}

function monthKey(monthStart: Date): string {
	return monthStart.toISOString().slice(0, MONTH_KEY_LENGTH);
}

export function monthlySpendStart(observedAt: Date, months: number): Date {
	return utcMonthStart(observedAt, months - 1);
}

export function billingMonthlySpend(
	observedAt: Date,
	months: number,
	costs: readonly BillingMonthlyCostDto[]
): BillingMonthlySpendDto {
	const totals = new Map(costs.map((cost) => [cost.month, cost.totalMicroUsd]));
	return {
		months: Array.from({ length: months }, (_, index) => {
			const month = monthKey(utcMonthStart(observedAt, months - 1 - index));
			return { month, totalMicroUsd: totals.get(month) ?? NO_SPEND };
		}),
		observedAt: observedAt.toISOString(),
	};
}

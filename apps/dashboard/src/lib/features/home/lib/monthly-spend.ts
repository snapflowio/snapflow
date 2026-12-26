/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingMonthlySpend } from '@snapflow/api-client';
import {
	type PeriodChange,
	periodChange,
} from '#lib/components/stat/period-change.ts';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';
import { sharePercent } from './share.ts';

const MONTH_START_SUFFIX = '-01T00:00:00Z';
const MONTH_LABEL_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'short',
	timeZone: 'UTC',
});
const PREVIOUS_FROM_END = -2;

export interface MonthlyBar {
	key: string;
	label: string;
	totalMicroUsd: string;
	sharePercent: number;
	highlighted: boolean;
}

export function monthLabel(month: string): string {
	return MONTH_LABEL_FORMAT.format(new Date(`${month}${MONTH_START_SUFFIX}`));
}

export function monthlyBars(spend: BillingMonthlySpend): MonthlyBar[] {
	const totals = spend.months.map((month) => BigInt(month.totalMicroUsd));
	let highest = 0n;
	for (const total of totals) {
		if (total > highest) highest = total;
	}
	const lastIndex = spend.months.length - 1;
	return spend.months
		.map((month, index) => ({
			key: month.month,
			label: monthLabel(month.month),
			totalMicroUsd: month.totalMicroUsd,
			sharePercent: sharePercent(totals[index] ?? 0n, highest),
			highlighted: index === lastIndex,
		}))
		.toReversed();
}

export function currentMonthSpend(spend: BillingMonthlySpend): string | null {
	return spend.months.at(-1)?.totalMicroUsd ?? null;
}

export function monthOverMonthChange(
	spend: BillingMonthlySpend
): PeriodChange | null {
	const current = spend.months.at(-1);
	const previous = spend.months.at(PREVIOUS_FROM_END);
	if (!current || !previous) return null;
	return periodChange(
		BigInt(current.totalMicroUsd),
		BigInt(previous.totalMicroUsd)
	);
}

export function hasMonthlySpend(spend: BillingMonthlySpend): boolean {
	return spend.months.some((month) => BigInt(month.totalMicroUsd) > 0n);
}

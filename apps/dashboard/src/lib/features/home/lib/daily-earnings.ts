/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostDailyEarnings,
	type HostEarningsSummary,
	PayoutReadiness,
} from '@snapflow/api-client';
import type { BarChartPoint } from '#lib/components/charts/bar-chart-option.ts';
import {
	type PeriodChange,
	periodChange,
} from '#lib/components/stat/period-change.ts';
import { payoutMinimumLabel } from '#lib/features/earnings/lib/earnings-copy.ts';
import { formatUsd } from '#lib/utils/usd.ts';

export function dailyEarningsPoints(
	earnings: HostDailyEarnings
): BarChartPoint[] {
	return earnings.days.map((day) => ({
		label: day.date,
		value: Number(day.earnedMicroUsd),
	}));
}

export function earningsChange(
	earnings: HostDailyEarnings
): PeriodChange | null {
	return periodChange(
		BigInt(earnings.totalMicroUsd),
		BigInt(earnings.previousTotalMicroUsd)
	);
}

export function hasEarnings(earnings: HostDailyEarnings): boolean {
	return BigInt(earnings.totalMicroUsd) > 0n;
}

export function nextPayoutCaption(summary: HostEarningsSummary): string {
	const withdrawable = `${formatUsd(summary.availableMicroUsd)} withdrawable`;
	if (summary.payoutReadiness === PayoutReadiness.NotSetUp) {
		return `${withdrawable}, set a payout wallet to be paid`;
	}
	if (summary.payoutReadiness === PayoutReadiness.Blocked) {
		return `${withdrawable}, payouts are blocked`;
	}
	return BigInt(summary.availableMicroUsd) >=
		BigInt(summary.payoutMinimumMicroUsd)
		? `${withdrawable}, paid out within a day`
		: `${withdrawable}, paid out at ${payoutMinimumLabel(summary)}`;
}

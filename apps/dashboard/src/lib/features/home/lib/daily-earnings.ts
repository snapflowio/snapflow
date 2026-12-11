/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	HostDailyEarnings,
	HostEscrowBalance,
} from '@snapflow/api-client';
import type { BarChartPoint } from '#lib/components/charts/bar-chart-option.ts';
import {
	belowMinimumLabel,
	shortDate,
} from '#lib/features/earnings/lib/earnings-copy.ts';
import { nextPayout } from '#lib/features/earnings/lib/earnings-status.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import { type PeriodChange, periodChange } from './period-change.ts';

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
	return (
		BigInt(earnings.totalMicroUsd) > 0n ||
		BigInt(earnings.previousTotalMicroUsd) > 0n
	);
}

export function nextPayoutCaption(balance: HostEscrowBalance): string {
	const due = nextPayout(balance);
	return due
		? `Next payout ${formatUsd(due.netMicroUsd)} on ${shortDate(due.at)}`
		: `Next payout: ${belowMinimumLabel(balance.payoutMinimumMicroUsd).toLowerCase()}`;
}

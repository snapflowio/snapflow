/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addDays } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type {
	HostDailyEarningDto,
	HostDailyEarningsDto,
} from '../../dto/payouts/host-daily-earnings.dto';

const DAY_KEY_LENGTH = 'YYYY-MM-DD'.length;
const NOTHING_EARNED = '0';

function utcDayStart(at: Date): Date {
	return new Date(
		Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
	);
}

function dayKey(dayStart: Date): string {
	return dayStart.toISOString().slice(0, DAY_KEY_LENGTH);
}

function windowStart(observedAt: Date, days: number): Date {
	return addDays(utcDayStart(observedAt), 1 - days);
}

export function hostEarningsQueryStart(observedAt: Date, days: number): Date {
	return addDays(windowStart(observedAt, days), -days);
}

export function hostDailyEarningsWindow(
	observedAt: Date,
	days: number,
	earnings: readonly HostDailyEarningDto[]
): HostDailyEarningsDto {
	const start = windowStart(observedAt, days);
	const firstKey = dayKey(start);
	const earned = new Map(earnings.map((day) => [day.date, day.earnedMicroUsd]));
	const window = Array.from({ length: days }, (_, index) => {
		const date = dayKey(addDays(start, index));
		return { date, earnedMicroUsd: earned.get(date) ?? NOTHING_EARNED };
	});
	const previous = earnings.filter((day) => day.date < firstKey);
	return {
		days: window,
		totalMicroUsd: MicroUsd.sum(
			window.map((day) => MicroUsd.parse(day.earnedMicroUsd))
		).toString(),
		previousTotalMicroUsd: MicroUsd.sum(
			previous.map((day) => MicroUsd.parse(day.earnedMicroUsd))
		).toString(),
		observedAt: observedAt.toISOString(),
	};
}

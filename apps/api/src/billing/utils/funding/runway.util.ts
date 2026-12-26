/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import type { MicroUsd } from '../../../common/values/micro-usd.value';
import { BILLING_POLICY } from '../../constants/billing-policy.constants';
import {
	FUNDING_POLICY,
	RUNWAY_WARNING_SECONDS,
	RUNWAY_WARNINGS_BY_URGENCY,
	type RunwayWarning,
} from '../../constants/funding.constants';

const HOUR_SECONDS = BigInt(SECONDS_PER_HOUR);
const STOP_WINDOW_SECONDS =
	(BILLING_POLICY.accountingWindowMinutes + FUNDING_POLICY.stopMarginMinutes) *
	SECONDS_PER_MINUTE;
const DISK_RETENTION_SECONDS =
	FUNDING_POLICY.diskRetentionDays * SECONDS_PER_DAY;

export function coverageMicroUsd(
	burnPerHour: MicroUsd,
	seconds: number
): MicroUsd {
	return burnPerHour.multiply(BigInt(seconds)).divideCeil(HOUR_SECONDS);
}

export function runwaySeconds(
	spendable: MicroUsd,
	burnPerHour: MicroUsd
): bigint | null {
	if (!burnPerHour.isPositive()) return null;
	return spendable.nonnegative().multiply(HOUR_SECONDS).quotient(burnPerHour);
}

export function runwayWarning(runway: bigint | null): RunwayWarning | null {
	if (runway === null) return null;
	return (
		RUNWAY_WARNINGS_BY_URGENCY.find(
			(level) => runway < BigInt(RUNWAY_WARNING_SECONDS[level])
		) ?? null
	);
}

export function warningIsNew(
	current: RunwayWarning,
	lastSent: RunwayWarning | null
): boolean {
	if (lastSent === null) return true;
	return (
		RUNWAY_WARNINGS_BY_URGENCY.indexOf(current) <
		RUNWAY_WARNINGS_BY_URGENCY.indexOf(lastSent)
	);
}

export function exhaustionMicroUsd(burnPerHour: MicroUsd): MicroUsd {
	return coverageMicroUsd(burnPerHour, STOP_WINDOW_SECONDS);
}

export function diskReserveMicroUsd(diskBurnPerHour: MicroUsd): MicroUsd {
	return coverageMicroUsd(diskBurnPerHour, DISK_RETENTION_SECONDS);
}

export function fundsExhausted(
	spendable: MicroUsd,
	burnPerHour: MicroUsd,
	stopWindowSeconds: number
): boolean {
	return (
		burnPerHour.isPositive() &&
		spendable.lessThan(coverageMicroUsd(burnPerHour, stopWindowSeconds))
	);
}

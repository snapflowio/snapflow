/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';

type Quantities = Record<string, string>;

const CONSUMED_UNITS = [
	['cpu', 'vCPU'],
	['memoryGiB', 'GiB memory'],
	['gpu', 'GPU'],
	['diskGiB', 'GiB disk'],
] as const;

const PRICED_UNITS = [
	['vcpuMillis', 'vCPU-hours'],
	['memoryGibMillis', 'GiB-hours of memory'],
	['gpuMillis', 'GPU-hours'],
	['runningDiskGibMillis', 'GiB-hours of disk while running'],
	['stoppedDiskGibMillis', 'GiB-hours of disk while stopped'],
] as const;

const quantityFormat = new Intl.NumberFormat('en-US', {
	maximumSignificantDigits: 4,
});

function listed(
	quantities: Quantities,
	units: readonly (readonly [string, string])[],
	divisor: number
): string[] {
	return units.flatMap(([key, unit]) => {
		const amount = Number(quantities[key] ?? 0) / divisor;
		return amount > 0 ? [`${quantityFormat.format(amount)} ${unit}`] : [];
	});
}

export function formatConsumedQuantities(quantities: Quantities): string {
	return [
		...listed(quantities, CONSUMED_UNITS, 1),
		formatDuration(
			Number(quantities['durationMillis'] ?? 0) / MILLISECONDS_PER_SECOND,
			DurationStyle.Long
		),
	].join(' · ');
}

export function formatPricedQuantities(quantities: Quantities): string {
	return listed(quantities, PRICED_UNITS, MILLISECONDS_PER_HOUR).join(' · ');
}

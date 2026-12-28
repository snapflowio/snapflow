/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DISPLAY_LOCALE, PERCENT_SCALE } from '#lib/utils/format.ts';

const SHARE_PRECISION = 10_000n;
const SMALLEST_SHOWN_PERCENT = 1;
const SHARE_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	style: 'percent',
	maximumFractionDigits: 0,
});

export function sharePercent(part: bigint, whole: bigint): number {
	if (whole <= 0n || part <= 0n) return 0;
	const scaled = (part * SHARE_PRECISION) / whole;
	return Math.min(
		PERCENT_SCALE,
		(Number(scaled) / Number(SHARE_PRECISION)) * PERCENT_SCALE
	);
}

export function formatSharePercent(percent: number): string {
	const shown = SHARE_FORMAT.format(
		(percent > 0 ? Math.max(SMALLEST_SHOWN_PERCENT, percent) : 0) /
			PERCENT_SCALE
	);
	return percent > 0 && percent < SMALLEST_SHOWN_PERCENT ? `<${shown}` : shown;
}

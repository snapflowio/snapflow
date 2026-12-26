/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

export type ChangeDirection = 'up' | 'down' | 'flat';

export interface PeriodChange {
	direction: ChangeDirection;
	label: string;
}

const BASIS_POINTS_PER_UNIT = 10_000n;
const CHANGE_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	style: 'percent',
	maximumFractionDigits: 0,
	signDisplay: 'exceptZero',
});

function directionOf(basisPoints: bigint): ChangeDirection {
	if (basisPoints > 0n) return 'up';
	if (basisPoints < 0n) return 'down';
	return 'flat';
}

export function periodChange(
	current: bigint,
	previous: bigint
): PeriodChange | null {
	if (previous <= 0n) return null;
	const basisPoints = ((current - previous) * BASIS_POINTS_PER_UNIT) / previous;
	return {
		direction: directionOf(basisPoints),
		label: CHANGE_FORMAT.format(
			Number(basisPoints) / Number(BASIS_POINTS_PER_UNIT)
		),
	};
}

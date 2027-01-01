/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_DAY,
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { DISPLAY_LOCALE, formatDate, formatMoment } from '#lib/utils/format.ts';

export const RELATIVE_TIME_WINDOW_DAYS = 7;
const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat(DISPLAY_LOCALE, {
	numeric: 'auto',
});

type TimeInput = string | Date;

function relativeLabel(
	amount: number,
	unit: Intl.RelativeTimeFormatUnit,
	isPast: boolean
): string {
	return RELATIVE_TIME_FORMAT.format(isPast ? -amount : amount, unit);
}

function relativeWithin(date: Date, now: Date): string | null {
	const diff = now.getTime() - date.getTime();
	const absDiff = Math.abs(diff);
	const isPast = diff > 0;

	if (absDiff < MILLISECONDS_PER_MINUTE)
		return relativeLabel(0, 'second', isPast);
	if (absDiff < MILLISECONDS_PER_HOUR) {
		return relativeLabel(
			Math.floor(absDiff / MILLISECONDS_PER_MINUTE),
			'minute',
			isPast
		);
	}
	if (absDiff < MILLISECONDS_PER_DAY) {
		return relativeLabel(
			Math.floor(absDiff / MILLISECONDS_PER_HOUR),
			'hour',
			isPast
		);
	}
	if (absDiff < RELATIVE_TIME_WINDOW_DAYS * MILLISECONDS_PER_DAY) {
		return relativeLabel(
			Math.floor(absDiff / MILLISECONDS_PER_DAY),
			'day',
			isPast
		);
	}
	return null;
}

export function formatRelativeTime(value: TimeInput, now = new Date()): string {
	return relativeWithin(new Date(value), now) ?? formatDate(value);
}

export function formatTimestamp(value: TimeInput, now = new Date()): string {
	return relativeWithin(new Date(value), now) ?? formatMoment(value, now);
}

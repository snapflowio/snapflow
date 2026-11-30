/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DISPLAY_LOCALE = 'en-US';

export const MILLISECONDS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const DAYS_PER_WEEK = 7;
export const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
export const SECONDS_PER_DAY = SECONDS_PER_HOUR * HOURS_PER_DAY;
export const MINUTES_PER_DAY = MINUTES_PER_HOUR * HOURS_PER_DAY;
export const MILLISECONDS_PER_MINUTE =
	MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE;
export const MILLISECONDS_PER_DAY = MILLISECONDS_PER_SECOND * SECONDS_PER_DAY;

export const PERCENT_SCALE = 100;
export const BASIS_POINTS_PER_PERCENT = 100;

const BYTES_PER_KIBIBYTE = 1024;
export const BYTES_PER_MEBIBYTE = BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE;
export const BYTES_PER_GIBIBYTE = BYTES_PER_MEBIBYTE * BYTES_PER_KIBIBYTE;

const MAXIMUM_PERCENT_FRACTION_DIGITS = 2;
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const WHOLE_BYTE_VALUE_THRESHOLD = 10;
const SMALL_BYTE_VALUE_FRACTION_DIGITS = 1;

const DATE_TIME_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	year: 'numeric',
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	second: '2-digit',
	timeZoneName: 'short',
});
const DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	dateStyle: 'medium',
});
const COUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE);
const PERCENT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	maximumFractionDigits: MAXIMUM_PERCENT_FRACTION_DIGITS,
});

type DateInput = string | Date;

export function formatDateTime(value: DateInput): string {
	return DATE_TIME_FORMAT.format(new Date(value));
}

export function formatDate(value: DateInput): string {
	return DATE_FORMAT.format(new Date(value));
}

export function formatOptionalDateTime(
	value: DateInput | null | undefined,
	emptyLabel: string
): string {
	return value ? formatDateTime(value) : emptyLabel;
}

export function formatCount(value: number): string {
	return COUNT_FORMAT.format(value);
}

export function formatBasisPointsPercent(basisPoints: number): string {
	return `${PERCENT_FORMAT.format(basisPoints / BASIS_POINTS_PER_PERCENT)}%`;
}

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes < BYTES_PER_KIBIBYTE)
		return `${bytes} B`;
	let value = bytes;
	let unitIndex = 0;
	while (value >= BYTES_PER_KIBIBYTE && unitIndex < BYTE_UNITS.length - 1) {
		value /= BYTES_PER_KIBIBYTE;
		unitIndex += 1;
	}
	const fractionDigits =
		value >= WHOLE_BYTE_VALUE_THRESHOLD ? 0 : SMALL_BYTE_VALUE_FRACTION_DIGITS;
	return `${value.toFixed(fractionDigits)} ${BYTE_UNITS[unitIndex]}`;
}

export const DurationStyle = {
	Compact: 'narrow',
	Long: 'long',
} as const satisfies Record<string, Intl.DurationFormatStyle>;

export type DurationStyle = (typeof DurationStyle)[keyof typeof DurationStyle];

const DURATION_UNITS = [
	['days', SECONDS_PER_DAY],
	['hours', SECONDS_PER_HOUR],
	['minutes', SECONDS_PER_MINUTE],
	['seconds', 1],
] as const satisfies readonly (readonly [Intl.DurationFormatUnit, number])[];
const MAXIMUM_DURATION_UNITS = 2;

const DURATION_FORMATS = {
	[DurationStyle.Compact]: new Intl.DurationFormat(DISPLAY_LOCALE, {
		style: DurationStyle.Compact,
	}),
	[DurationStyle.Long]: new Intl.DurationFormat(DISPLAY_LOCALE, {
		style: DurationStyle.Long,
	}),
} satisfies Record<DurationStyle, Intl.DurationFormat>;

const ZERO_DURATION_FORMATS = {
	[DurationStyle.Compact]: new Intl.DurationFormat(DISPLAY_LOCALE, {
		style: DurationStyle.Compact,
		secondsDisplay: 'always',
	}),
	[DurationStyle.Long]: new Intl.DurationFormat(DISPLAY_LOCALE, {
		style: DurationStyle.Long,
		secondsDisplay: 'always',
	}),
} satisfies Record<DurationStyle, Intl.DurationFormat>;

export function formatDuration(
	totalSeconds: number,
	style: DurationStyle
): string {
	let remaining = Math.max(0, Math.floor(totalSeconds));
	const parts = DURATION_UNITS.map(([unit, seconds]) => {
		const amount = Math.floor(remaining / seconds);
		remaining %= seconds;
		return [unit, amount] as const;
	});
	const first = parts.findIndex(([, amount]) => amount > 0);
	if (first < 0) return ZERO_DURATION_FORMATS[style].format({ seconds: 0 });
	return DURATION_FORMATS[style].format(
		Object.fromEntries(parts.slice(first, first + MAXIMUM_DURATION_UNITS))
	);
}

const MORE_SUFFIX = '+';

export function countLabel(
	count: number,
	singular: string,
	plural = `${singular}s`,
	hasMore = false
): string {
	const noun = count === 1 && !hasMore ? singular : plural;
	return `${formatCount(count)}${hasMore ? MORE_SUFFIX : ''} ${noun}`;
}

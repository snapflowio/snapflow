/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import {
	MILLISECONDS_PER_DAY,
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';

export const DISPLAY_LOCALE = 'en-US';

export function parseWholeNumber(
	text: string,
	minimum = 0,
	maximum = Number.MAX_SAFE_INTEGER
): number | null {
	const trimmed = text.trim();
	if (!DECIMAL_STRING_PATTERN.test(trimmed)) return null;
	const value = Number(trimmed);
	return value >= minimum && value <= maximum ? value : null;
}

export const WHOLE_NUMBER_MESSAGE = 'Enter a whole number';

interface WholeNumberTextOptions {
	minimum?: number;
	maximum?: number;
	optional?: boolean;
	message?: string;
}

export function wholeNumberText({
	minimum = 0,
	maximum = Number.MAX_SAFE_INTEGER,
	optional = false,
	message = WHOLE_NUMBER_MESSAGE,
}: WholeNumberTextOptions = {}) {
	return z
		.string()
		.trim()
		.refine(
			(text) =>
				(optional && text === '') ||
				parseWholeNumber(text, minimum, maximum) !== null,
			message
		);
}

export const PERCENT_SCALE = 100;
export const BASIS_POINTS_PER_PERCENT = 100;
export const MAXIMUM_PERCENT_FRACTION_DIGITS = 2;
export const MAXIMUM_PERCENT_BASIS_POINTS =
	PERCENT_SCALE * BASIS_POINTS_PER_PERCENT;

const PERCENT_INPUT_PATTERN = new RegExp(
	`^\\d+(\\.\\d{1,${MAXIMUM_PERCENT_FRACTION_DIGITS}})?$`
);

export function parsePercentBasisPoints(
	text: string,
	minimumBasisPoints = 0,
	maximumBasisPoints = MAXIMUM_PERCENT_BASIS_POINTS
): number | null {
	const trimmed = text.trim();
	if (!PERCENT_INPUT_PATTERN.test(trimmed)) return null;
	const basisPoints = Math.round(Number(trimmed) * BASIS_POINTS_PER_PERCENT);
	return basisPoints >= minimumBasisPoints && basisPoints <= maximumBasisPoints
		? basisPoints
		: null;
}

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
const MOMENT_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
});
const YEARLESS_WINDOW_DAYS = 180;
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

export function formatMoment(value: DateInput, now = new Date()): string {
	const date = new Date(value);
	const age = Math.abs(now.getTime() - date.getTime());
	return age < YEARLESS_WINDOW_DAYS * MILLISECONDS_PER_DAY
		? MOMENT_FORMAT.format(date)
		: formatDate(date);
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

export const DurationStyle = {
	Compact: 'narrow',
	Long: 'long',
} as const satisfies Record<string, Intl.DurationFormatStyle>;

export type DurationStyle = (typeof DurationStyle)[keyof typeof DurationStyle];

const DURATION_UNITS = [
	['days', 'day', SECONDS_PER_DAY],
	['hours', 'hour', SECONDS_PER_HOUR],
	['minutes', 'minute', SECONDS_PER_MINUTE],
	['seconds', 'second', 1],
] as const satisfies readonly (readonly [
	Intl.DurationFormatUnit,
	Intl.DurationFormatUnitSingular,
	number,
])[];
const MAXIMUM_DURATION_UNITS = 2;

const SecondsDisplay = {
	Always: 'always',
	Auto: 'auto',
} as const satisfies Record<string, Intl.DurationFormatDisplayOption>;

type DurationUnit = (typeof DURATION_UNITS)[number][0];
type DurationAmount = readonly [DurationUnit, number];
type DurationFormatter = (amounts: readonly DurationAmount[]) => string;

const ZERO_DURATION: readonly DurationAmount[] = [['seconds', 0]];

function nativeDurationFormatter(
	style: DurationStyle,
	secondsDisplay: Intl.DurationFormatDisplayOption
): DurationFormatter {
	const format = new Intl.DurationFormat(DISPLAY_LOCALE, {
		style,
		secondsDisplay,
	});
	return (amounts) => format.format(Object.fromEntries(amounts));
}

function listDurationFormatter(style: DurationStyle): DurationFormatter {
	const list = new Intl.ListFormat(DISPLAY_LOCALE, { type: 'unit', style });
	const unitFormats = new Map(
		DURATION_UNITS.map(([unit, singular]) => [
			unit,
			new Intl.NumberFormat(DISPLAY_LOCALE, {
				style: 'unit',
				unit: singular,
				unitDisplay: style,
			}),
		])
	);
	return (amounts) =>
		list.format(
			amounts.flatMap(([unit, amount]) => {
				const unitFormat = unitFormats.get(unit);
				return unitFormat ? [unitFormat.format(amount)] : [];
			})
		);
}

const durationFormatters = new Map<string, DurationFormatter>();

function durationFormatter(
	style: DurationStyle,
	secondsDisplay: Intl.DurationFormatDisplayOption
): DurationFormatter {
	const key = `${style}:${secondsDisplay}`;
	const cached = durationFormatters.get(key);
	if (cached) return cached;
	const formatter =
		'DurationFormat' in Intl
			? nativeDurationFormatter(style, secondsDisplay)
			: listDurationFormatter(style);
	durationFormatters.set(key, formatter);
	return formatter;
}

export function formatDuration(
	totalSeconds: number,
	style: DurationStyle
): string {
	let remaining = Math.max(0, Math.floor(totalSeconds));
	const amounts = DURATION_UNITS.map(([unit, , seconds]): DurationAmount => {
		const amount = Math.floor(remaining / seconds);
		remaining %= seconds;
		return [unit, amount];
	});
	const first = amounts.findIndex(([, amount]) => amount > 0);
	if (first < 0)
		return durationFormatter(style, SecondsDisplay.Always)(ZERO_DURATION);
	return durationFormatter(
		style,
		SecondsDisplay.Auto
	)(
		amounts
			.slice(first, first + MAXIMUM_DURATION_UNITS)
			.filter(([, amount]) => amount > 0)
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

export function toOptionalNumber(value: string): number | undefined {
	return value.trim() === '' ? undefined : Number(value);
}

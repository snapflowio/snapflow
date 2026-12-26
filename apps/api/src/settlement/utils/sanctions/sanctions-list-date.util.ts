/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SANCTIONS_LIST_TEXT } from '../../constants/sanctions-list-formats.constants';

export function calendarDate(
	year: number,
	month: number,
	day: number,
	description: string
): Date {
	const date = new Date(Date.UTC(year, month - 1, day));
	if (
		date.getUTCFullYear() !== year ||
		date.getUTCMonth() !== month - 1 ||
		date.getUTCDate() !== day
	) {
		throw new Error(`${description} is not a valid calendar date`);
	}
	return date;
}

export function patternDate(
	value: string,
	pattern: RegExp,
	order: {
		readonly year: number;
		readonly month: number;
		readonly day: number;
	},
	description: string
): Date {
	const match = pattern.exec(value);
	if (!match) {
		throw new Error(
			`${description} "${value}" does not have the expected format`
		);
	}
	return calendarDate(
		Number(match[order.year]),
		Number(match[order.month]),
		Number(match[order.day]),
		`${description} "${value}"`
	);
}

export function timestamp(
	value: string | undefined,
	description: string
): Date {
	const date = new Date(value ?? '');
	if (!value || Number.isNaN(date.getTime())) {
		throw new Error(`${description} "${value ?? ''}" is not a valid timestamp`);
	}
	return date;
}

export function isoDate(date: Date): string {
	return date.toISOString().slice(0, SANCTIONS_LIST_TEXT.ISO_DATE_LENGTH);
}

export function recordCount(value: string, description: string): number {
	if (!SANCTIONS_LIST_TEXT.RECORD_COUNT_PATTERN.test(value)) {
		throw new Error(`${description} "${value}" is not a record count`);
	}
	return Number(value);
}

function yearRange(from: number, to: number): number[] {
	const span = to - from;
	if (span < 0 || span > SANCTIONS_LIST_TEXT.MAXIMUM_YEAR_RANGE)
		return [from, to];
	return Array.from({ length: span + 1 }, (_, offset) => from + offset);
}

export function yearsInText(text: string | undefined): number[] {
	const years = (text?.match(SANCTIONS_LIST_TEXT.YEAR_PATTERN) ?? []).map(
		Number
	);
	const first = years.at(0);
	const last = years.at(-1);
	if (
		first === undefined ||
		last === undefined ||
		!text?.includes(SANCTIONS_LIST_TEXT.YEAR_RANGE_MARKER)
	) {
		return years;
	}
	return yearRange(first, last);
}

export function yearSpan(
	from: string | undefined,
	to: string | undefined
): number[] {
	const [first] = yearsInText(from);
	const [last] = yearsInText(to);
	if (first === undefined || last === undefined) {
		return [...yearsInText(from), ...yearsInText(to)];
	}
	return yearRange(first, last);
}

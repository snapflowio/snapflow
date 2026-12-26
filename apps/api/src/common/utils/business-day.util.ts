/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DAYS_PER_WEEK,
	MILLISECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	LAST_OCCURRENCE,
	US_FEDERAL_HOLIDAYS,
	Weekday,
} from '../constants/business-day.constants';

type Holiday = (typeof US_FEDERAL_HOLIDAYS)[number];

const FIRST_DAY_OF_MONTH = 1;
const FIRST_OCCURRENCE = 1;
const DAY_STEP = 1;
const LAST_MILLISECOND = 1;

function weekdayInMonth(
	year: number,
	month: number,
	weekday: number,
	nth: number
): Temporal.PlainDate {
	const first = Temporal.PlainDate.from({
		year,
		month,
		day: FIRST_DAY_OF_MONTH,
	});
	if (nth === LAST_OCCURRENCE) {
		const last = first.with({ day: first.daysInMonth });
		return last.subtract({
			days: (last.dayOfWeek - weekday + DAYS_PER_WEEK) % DAYS_PER_WEEK,
		});
	}
	const offset = (weekday - first.dayOfWeek + DAYS_PER_WEEK) % DAYS_PER_WEEK;
	return first.add({
		days: offset + (nth - FIRST_OCCURRENCE) * DAYS_PER_WEEK,
	});
}

function observed(date: Temporal.PlainDate): Temporal.PlainDate {
	switch (date.dayOfWeek) {
		case Weekday.SATURDAY:
			return date.subtract({ days: DAY_STEP });
		case Weekday.SUNDAY:
			return date.add({ days: DAY_STEP });
		default:
			return date;
	}
}

function holidayDate(year: number, holiday: Holiday): Temporal.PlainDate {
	return holiday.kind === 'fixed'
		? Temporal.PlainDate.from({ year, month: holiday.month, day: holiday.day })
		: weekdayInMonth(year, holiday.month, holiday.weekday, holiday.nth);
}

const OBSERVED_HOLIDAYS = new Map<number, ReadonlySet<string>>();

function observedHolidays(year: number): ReadonlySet<string> {
	const known = OBSERVED_HOLIDAYS.get(year);
	if (known) return known;
	const holidays = new Set(
		[year, year + DAY_STEP].flatMap((holidayYear) =>
			US_FEDERAL_HOLIDAYS.map((holiday) =>
				observed(holidayDate(holidayYear, holiday)).toString()
			)
		)
	);
	OBSERVED_HOLIDAYS.set(year, holidays);
	return holidays;
}

export function isBusinessDay(date: Temporal.PlainDate): boolean {
	return (
		date.dayOfWeek !== Weekday.SATURDAY &&
		date.dayOfWeek !== Weekday.SUNDAY &&
		!observedHolidays(date.year).has(date.toString())
	);
}

export function addBusinessDays(
	date: Temporal.PlainDate,
	count: number
): Temporal.PlainDate {
	let current = date;
	let remaining = count;
	while (remaining > 0) {
		current = current.add({ days: DAY_STEP });
		if (isBusinessDay(current)) remaining -= DAY_STEP;
	}
	return current;
}

export function calendarDateIn(
	instant: Date,
	timeZone: string
): Temporal.PlainDate {
	return Temporal.Instant.fromEpochMilliseconds(instant.getTime())
		.toZonedDateTimeISO(timeZone)
		.toPlainDate();
}

export function endOfDay(day: Temporal.PlainDate, timeZone: string): Date {
	return new Date(
		day
			.add({ days: DAY_STEP })
			.toZonedDateTime(timeZone)
			.toInstant()
			.subtract({ milliseconds: LAST_MILLISECOND }).epochMilliseconds
	);
}

export function endOfBusinessDaysAfter(
	instant: Date,
	count: number,
	timeZone: string
): Date {
	const counted = addBusinessDays(calendarDateIn(instant, timeZone), count);
	return endOfDay(
		isBusinessDay(counted) ? counted : addBusinessDays(counted, DAY_STEP),
		timeZone
	);
}

export function addBusinessHours(
	instant: Date,
	hours: number,
	timeZone: string
): Date {
	let at = instant;
	let remaining = hours;
	while (remaining > 0) {
		at = new Date(at.getTime() + MILLISECONDS_PER_HOUR);
		if (isBusinessDay(calendarDateIn(at, timeZone))) remaining -= 1;
	}
	return at;
}

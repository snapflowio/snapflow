/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DISPLAY_LOCALE } from '#lib/utils/format.ts';
import { monthStart } from './billing-usage-period.ts';

const OBSERVED_AT_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	month: 'short',
	timeZone: 'UTC',
});

export function formatObservedAt(value: Date): string {
	return `${OBSERVED_AT_FORMAT.format(value)} UTC`;
}

const STATEMENT_MONTH_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'long',
	timeZone: 'UTC',
	year: 'numeric',
});
const STATEMENT_PERIOD_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	dateStyle: 'medium',
	timeZone: 'UTC',
});

export function formatStatementMonth(month: string): string {
	return STATEMENT_MONTH_FORMAT.format(monthStart(month));
}

export function formatStatementPeriod(start: string, end: string): string {
	return STATEMENT_PERIOD_FORMAT.formatRange(
		new Date(start),
		new Date(Date.parse(end) - 1)
	);
}

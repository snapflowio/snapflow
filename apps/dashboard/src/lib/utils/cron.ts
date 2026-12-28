/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CRON_PRESETS,
	DEFAULT_TIME_ZONE,
} from '@snapflow/schemas/common/constants/cron.constants';
import {
	cronIssue,
	isTimeZone,
	nextCronRun,
} from '@snapflow/schemas/common/utils/cron.util';
import cronstrue from 'cronstrue';

export const CRON_OPTIONS = CRON_PRESETS.map(({ label, expression }) => ({
	label,
	value: expression as string,
}));

export const TIME_ZONE_OPTIONS = [
	...new Set([DEFAULT_TIME_ZONE, ...Intl.supportedValuesOf('timeZone')]),
].map((timeZone) => ({ value: timeZone, label: timeZone }));

export function cronLabel(expression: string): string {
	const preset = CRON_OPTIONS.find(({ value }) => value === expression);
	if (preset) return preset.label;
	return cronIssue(expression) === null
		? cronstrue.toString(expression, {
				use24HourTimeFormat: true,
				throwExceptionOnParseError: false,
			})
		: expression;
}

export function upcomingCronRun(
	expression: string,
	timeZone: string,
	after: Date
): Date | null {
	if (cronIssue(expression) !== null || !isTimeZone(timeZone)) return null;
	return nextCronRun(expression, timeZone, after);
}

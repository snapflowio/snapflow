/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { Cron } from 'croner';
import { CRON_MESSAGES } from '../constants/cron.constants';

const CRON_MODE = '5-part';

function cronOf(expression: string, timeZone?: string): Cron {
	return new Cron(expression, {
		mode: CRON_MODE,
		paused: true,
		timezone: timeZone,
	});
}

export function cronIssue(expression: string): string | null {
	try {
		return cronOf(expression).nextRun() ? null : CRON_MESSAGES.NEVER_RUNS;
	} catch {
		return CRON_MESSAGES.INVALID;
	}
}

export function nextCronRun(
	expression: string,
	timeZone: string,
	after: Date
): Date | null {
	return cronOf(expression, timeZone).nextRun(after);
}

export function isTimeZone(value: string): boolean {
	try {
		return Boolean(new Intl.DateTimeFormat(undefined, { timeZone: value }));
	} catch {
		return false;
	}
}

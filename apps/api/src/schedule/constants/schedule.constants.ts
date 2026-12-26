/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const SCHEDULE_DISPATCH_JOB = 'dispatch-schedules';

export const SCHEDULE_CATCH_UP_SECONDS = 10 * SECONDS_PER_MINUTE;

export const SCHEDULE_FAILURE_LIMIT = {
	CONSECUTIVE: 10,
	MINIMUM_SPAN_SECONDS: SECONDS_PER_DAY,
} as const;

export const SCHEDULE_FAILURE_REMINDER_SECONDS = SECONDS_PER_DAY;

export const SCHEDULE_SHELL_COMMAND_FLAG = '-c';

export const SCHEDULE_RUNS_LIST_LIMIT = 100;

export const SCHEDULE_REASON = {
	MISSED:
		'Skipped: this run was due while Snapflow was unavailable. The schedule continues at its next time.',
	NOT_RUNNING: 'Skipped: the service was not running.',
	SUSPENDED: 'Skipped: the organization is suspended.',
	DISABLED:
		'Turned off after at least 10 failed runs in a row over more than 24 hours. Fix the command, then turn the schedule on again.',
	SCHEDULE_DELETED: 'The schedule of this run was deleted',
	SERVICE_DELETED: 'The service of this run was deleted',
} as const;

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

export const CRON_EXPRESSION_MAXIMUM_LENGTH = 255;

export const CRON_PRESETS = [
	{ label: 'Every minute', expression: '* * * * *' },
	{ label: 'Every hour', expression: '0 * * * *' },
	{ label: 'Every day at midnight', expression: '0 0 * * *' },
	{ label: 'Every Sunday at midnight', expression: '0 0 * * 0' },
	{
		label: 'Every month on the 1st at midnight',
		expression: '0 0 1 * *',
	},
	{ label: 'Every 15 minutes', expression: '*/15 * * * *' },
	{ label: 'Every weekday at midnight', expression: '0 0 * * 1-5' },
] as const;

export const DEFAULT_TIME_ZONE = 'UTC';

export const CRON_MESSAGES = {
	REQUIRED: 'Cron expression is required',
	INVALID:
		'Enter a cron expression with five fields: minute, hour, day of month, month and day of week',
	NEVER_RUNS: 'This cron expression never runs. Check the day and the month',
	TIME_ZONE: 'Enter an IANA time zone, for example Europe/Berlin',
} as const;

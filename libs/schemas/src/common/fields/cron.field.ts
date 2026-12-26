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

import * as z from 'zod';
import {
	CRON_EXPRESSION_MAXIMUM_LENGTH,
	CRON_MESSAGES,
} from '../constants/cron.constants';
import { cronIssue, isTimeZone } from '../utils/cron.util';

export const cronExpressionField = z
	.string()
	.trim()
	.min(1, { error: CRON_MESSAGES.REQUIRED, abort: true })
	.max(CRON_EXPRESSION_MAXIMUM_LENGTH)
	.superRefine((expression, context) => {
		const issue = cronIssue(expression);
		if (issue) context.addIssue({ code: 'custom', message: issue });
	})
	.meta({
		description:
			'Cron expression with five fields: minute, hour, day of month, month and day of week',
		example: '0 3 * * *',
	});

export const timeZoneField = z
	.string()
	.trim()
	.refine(isTimeZone, CRON_MESSAGES.TIME_ZONE)
	.meta({
		description: 'IANA time zone the cron expression is evaluated in',
		example: 'Europe/Berlin',
	});

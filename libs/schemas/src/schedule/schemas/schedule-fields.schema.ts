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
import { safeDisplayString } from '../../common/fields/string.field';
import {
	SCHEDULE_LIMITS,
	SCHEDULE_MESSAGES,
} from '../constants/schedule.constants';

export const scheduleNameField = safeDisplayString
	.min(1, SCHEDULE_MESSAGES.NAME_REQUIRED)
	.max(SCHEDULE_LIMITS.MAXIMUM_NAME_LENGTH);

export const scheduleDescriptionField = z
	.string()
	.trim()
	.max(SCHEDULE_LIMITS.MAXIMUM_DESCRIPTION_LENGTH);

export const scheduleCommandField = z
	.string()
	.refine(
		(command) => command.trim() !== '',
		SCHEDULE_MESSAGES.COMMAND_REQUIRED
	)
	.max(SCHEDULE_LIMITS.MAXIMUM_COMMAND_LENGTH)
	.meta({
		description: 'Command the shell runs in the container',
		example: 'php artisan schedule:run',
	});

export const scheduleTimeoutField = z
	.int()
	.min(SCHEDULE_LIMITS.MINIMUM_TIMEOUT_SECONDS)
	.max(SCHEDULE_LIMITS.MAXIMUM_TIMEOUT_SECONDS)
	.meta({
		description:
			'Seconds after which a run that is still going is stopped and marked failed',
	});

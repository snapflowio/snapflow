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
import { queryInteger } from '../../common/fields/query.field';
import { CONTAINER_NAME_PATTERN } from '../../workload/constants/workload.constants';
import {
	LOG_CONTAINER_NAME_MAX_LENGTH,
	LOG_SEARCH_MAX_LENGTH,
	LOG_SINCE_ALL,
	LOG_SINCE_INVALID_MESSAGE,
	LOG_SINCE_PATTERN,
	LOG_TAIL,
} from '../constants/log.constants';

export const logContainerName = z
	.string()
	.max(LOG_CONTAINER_NAME_MAX_LENGTH)
	.regex(CONTAINER_NAME_PATTERN);

export const logQuerySchema = z.strictObject({
	container: logContainerName
		.optional()
		.meta({ description: 'Only lines of this container' }),
	tail: queryInteger()
		.min(LOG_TAIL.MINIMUM)
		.max(LOG_TAIL.MAXIMUM)
		.default(LOG_TAIL.DEFAULT)
		.meta({ description: 'Number of most recent lines to return' }),
	since: z
		.string()
		.regex(LOG_SINCE_PATTERN, LOG_SINCE_INVALID_MESSAGE)
		.default(LOG_SINCE_ALL)
		.meta({
			description: 'Only lines newer than this duration, such as 30m or 6h',
		}),
	search: z
		.string()
		.max(LOG_SEARCH_MAX_LENGTH)
		.optional()
		.meta({ description: 'Case-insensitive text the lines must contain' }),
});

export type LogQuery = z.output<typeof logQuerySchema>;

export const serviceLogQuerySchema = logQuerySchema.extend({
	deploymentId: z.uuid().optional().meta({
		description: 'Only lines of the version that this deployment started',
	}),
});

export type ServiceLogQuery = z.output<typeof serviceLogQuerySchema>;

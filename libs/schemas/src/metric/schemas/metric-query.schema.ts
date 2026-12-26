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
import { logContainerName } from '../../log/schemas/log-query.schema';
import {
	METRIC_SINCE_DEFAULT,
	METRIC_SINCE_INVALID_MESSAGE,
	METRIC_SINCE_PATTERN,
} from '../constants/metric.constants';

export const metricQuerySchema = z.strictObject({
	container: logContainerName
		.optional()
		.meta({ description: 'Only samples of this container' }),
	since: z
		.string()
		.regex(METRIC_SINCE_PATTERN, METRIC_SINCE_INVALID_MESSAGE)
		.default(METRIC_SINCE_DEFAULT)
		.meta({
			description: 'Only samples newer than this duration, such as 30m or 6h',
		}),
});

export type MetricQuery = z.output<typeof metricQuerySchema>;

export const requestMetricQuerySchema = metricQuerySchema.pick({ since: true });

export type RequestMetricQuery = z.output<typeof requestMetricQuerySchema>;

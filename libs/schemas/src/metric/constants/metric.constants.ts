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

export const METRIC_SAMPLE_INTERVAL_SECONDS = 30;

export const REQUEST_METRIC_INTERVAL_SECONDS = 60;

export const METRIC_SINCE_DEFAULT = '1h';
export const METRIC_SINCE_PATTERN = /^\d+[mhd]$/;
export const METRIC_SINCE_INVALID_MESSAGE = 'Invalid since format';

export const METRIC_SINCE_PRESETS = [
	{ label: 'Last 15 minutes', value: '15m' },
	{ label: 'Last hour', value: METRIC_SINCE_DEFAULT },
	{ label: 'Last 6 hours', value: '6h' },
	{ label: 'Last 24 hours', value: '24h' },
] as const;

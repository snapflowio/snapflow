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

export const LOG_TAIL = {
	MINIMUM: 1,
	MAXIMUM: 10_000,
	DEFAULT: 100,
} as const;

export const LOG_LINE_SEPARATOR = '\n';

export const LOG_SINCE_ALL = 'all';
export const LOG_SINCE_PATTERN = /^(all|\d+[smhd])$/;
export const LOG_SINCE_INVALID_MESSAGE = 'Invalid since format';

export const LOG_SEARCH_MAX_LENGTH = 500;

export const LOG_CONTAINER_NAME_MAX_LENGTH = 128;

export const LOG_SINCE_UNIT_MILLISECONDS = {
	s: 1_000,
	m: 60_000,
	h: 3_600_000,
	d: 86_400_000,
} as const;

export const LOG_SINCE_LONGEST_PRESET = '336h';

export const LOG_SINCE_PRESETS = [
	{ label: 'Last hour', value: '1h' },
	{ label: 'Last 6 hours', value: '6h' },
	{ label: 'Last 24 hours', value: '24h' },
	{ label: 'Last 7 days', value: '168h' },
	{ label: 'Last 14 days', value: LOG_SINCE_LONGEST_PRESET },
] as const;

export const LOG_TAIL_PRESETS = [100, 500, 1_000, 5_000, 10_000] as const;

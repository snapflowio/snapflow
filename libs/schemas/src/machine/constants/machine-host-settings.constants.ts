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

import {
	HOURS_PER_DAY,
	MINUTES_PER_DAY,
	MINUTES_PER_HOUR,
} from '../../common/constants/time.constants.js';

export const MACHINE_MAINTENANCE_WINDOW = {
	MAXIMUM_START_MINUTE_UTC: MINUTES_PER_DAY - 1,
	MINIMUM_DURATION_MINUTES: MINUTES_PER_HOUR,
	MAXIMUM_DURATION_MINUTES: (HOURS_PER_DAY / 2) * MINUTES_PER_HOUR,
} as const;

export const MACHINE_DEFAULT_MAINTENANCE_WINDOW = {
	startMinuteUtc: 4 * MINUTES_PER_HOUR,
	durationMinutes: 2 * MINUTES_PER_HOUR,
} as const;

export const MACHINE_OFFER_LIMITS = {
	MINIMUM: 1,
	MAXIMUM_VCPUS: 1_024,
	MAXIMUM_MEMORY_GIB: 16_384,
	MAXIMUM_DISK_GIB: 1_048_576,
} as const;

export const MACHINE_UNCLAIMED_FLOAT_LIMITS = {
	MINIMUM: 1n,
	MAXIMUM: 1_000_000_000_000n,
	DEFAULT: 25_000_000n,
} as const;

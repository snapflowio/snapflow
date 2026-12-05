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
	MINUTES_PER_DAY,
	MINUTES_PER_HOUR,
} from '../../common/constants/time.constants.js';

const CLOCK_DIGITS = 2;

function pad(value: number): string {
	return value.toString().padStart(CLOCK_DIGITS, '0');
}

export function minutesToClock(minutes: number): string {
	return `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
}

export function formatMaintenanceWindow(
	startMinuteUtc: number,
	durationMinutes: number
): string {
	const end = (startMinuteUtc + durationMinutes) % MINUTES_PER_DAY;
	return `${minutesToClock(startMinuteUtc)} to ${minutesToClock(end)} UTC`;
}

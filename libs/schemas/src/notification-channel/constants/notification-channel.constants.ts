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

export const NOTIFICATION_CHANNEL_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 50,
	NAME_MAX_LENGTH: 100,
	FIELD_MAX_LENGTH: 2_048,
	HEADERS_MAX: 50,
	EMAIL_RECIPIENTS_MAX: 50,
} as const;

export const GOTIFY_PRIORITY = { MINIMUM: 1, MAXIMUM: 10, DEFAULT: 5 } as const;

export const NTFY_PRIORITY = { MINIMUM: 1, MAXIMUM: 5, DEFAULT: 3 } as const;

export const PUSHOVER_PRIORITY = {
	MINIMUM: -2,
	MAXIMUM: 2,
	DEFAULT: 0,
	EMERGENCY: 2,
} as const;

export const PUSHOVER_RETRY_MINIMUM_SECONDS = 30;

export const PUSHOVER_EXPIRE_SECONDS = { MINIMUM: 1, MAXIMUM: 10_800 } as const;

export const PUSHOVER_EMERGENCY_MESSAGE =
	'Retry and expire are required for emergency priority (2)';

export const DECORATION_DEFAULT = true;

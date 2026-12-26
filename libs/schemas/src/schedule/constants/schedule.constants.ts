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
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '../../common/constants/time.constants';

export const SCHEDULE_LIMITS = {
	MAXIMUM_PER_SERVICE: 50,
	MAXIMUM_NAME_LENGTH: 255,
	MAXIMUM_DESCRIPTION_LENGTH: 2_000,
	MAXIMUM_COMMAND_LENGTH: 64 * 1_024,
	MINIMUM_TIMEOUT_SECONDS: 1,
	MAXIMUM_TIMEOUT_SECONDS: SECONDS_PER_DAY,
} as const;

export const DEFAULT_SCHEDULE_TIMEOUT_SECONDS = SECONDS_PER_HOUR;

export const SCHEDULE_MESSAGES = {
	NAME_REQUIRED: 'Name is required',
	COMMAND_REQUIRED: 'Command is required',
	SERVICE_NAME_REQUIRED: 'Service name is required',
} as const;

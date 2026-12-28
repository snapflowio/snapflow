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

export const VOLUME_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;

export const SERVICE_MOUNT_LIMITS = {
	MAXIMUM_FILE_MOUNTS_BYTES: 256 * 1_024,
	MAXIMUM_MOUNTS_PER_SERVICE: 32,
	MAXIMUM_PATH_LENGTH: 4_096,
} as const;

export const SERVICE_MOUNT_MESSAGES = {
	VOLUME_NAME:
		'Volume name must start with a letter or number and contain only letters, numbers, dots, underscores and hyphens',
	VOLUME_NAME_REQUIRED: 'Volume name is required for volume mounts',
	FILE_PATH_REQUIRED: 'File path is required for file mounts',
	MOUNT_PATH_ABSOLUTE:
		'Mount path must be an absolute path without a slash at the end',
} as const;

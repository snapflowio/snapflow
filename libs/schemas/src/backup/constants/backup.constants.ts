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

import { BYTES_PER_GIB } from '../../common/constants/byte.constants';

export const BACKUP_LIMITS = {
	MAXIMUM_PER_SERVICE: 20,
	MAXIMUM_NAME_LENGTH: 255,
	MAXIMUM_PREFIX_LENGTH: 255,
	MAXIMUM_CUSTOM_NAME_LENGTH: 100,
	MAXIMUM_KEEP_LATEST: 10_000,
	MAXIMUM_AGE_DAYS: 3_650,
	MAXIMUM_TOTAL_SIZE_GIB: 1_000_000,
	MAXIMUM_ALERT_DAYS: 365,
	MAXIMUM_FILE_KEY_LENGTH: 1_024,
	MAXIMUM_SEARCH_LENGTH: 255,
	MAXIMUM_CREDENTIAL_LENGTH: 255,
} as const;

export const DATABASE_IMPORT_MAXIMUM_BYTES = 5 * BYTES_PER_GIB;

export const DEFAULT_BACKUP_PREFIX = '/';

export const BACKUP_CUSTOM_NAME_PATTERN = /^(?:[a-zA-Z0-9][a-zA-Z0-9._-]*)?$/;

export const BACKUP_PREFIX_PATTERN =
	/^(?!(?:.*\/)?\.{1,2}(?:\/|$))[\x20-\x7e]+$/;

export const BACKUP_CREDENTIAL_PATTERN = /^\P{Cc}+$/u;

export const BACKUP_MESSAGES = {
	NAME_REQUIRED: 'Name is required',
	PREFIX_REQUIRED: 'Prefix is required',
	PREFIX:
		'Use letters, digits and symbols without accents, and no folder named "." or ".."',
	CUSTOM_NAME_LENGTH: 'Custom name must be 100 characters or less',
	CUSTOM_NAME:
		'Must start with a letter or number; only letters, numbers, dots, hyphens and underscores are allowed',
	DATABASE_REQUIRED: 'Database is required',
	FILE_REQUIRED: 'Choose a backup file',
	CREDENTIAL: 'Use at least one character and no line breaks',
} as const;

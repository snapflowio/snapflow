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

import { BYTES_PER_KIB } from '../../common/constants/byte.constants';

export const SERVICE_PATCH_LIMITS = {
	MAXIMUM_PATCHES_PER_SERVICE: 100,
	MAXIMUM_PATCHES_BYTES: 512 * BYTES_PER_KIB,
	MAXIMUM_PATH_BYTES: 1_024,
} as const;

export const SERVICE_PATCH_MESSAGES = {
	PATH_REQUIRED: 'File path is required',
	PATH_TOO_LONG: `File path can be at most ${SERVICE_PATCH_LIMITS.MAXIMUM_PATH_BYTES} bytes long`,
	PATH_CONTROL_CHARACTERS:
		'File path must not contain line breaks or other control characters',
	PATH_BACKSLASH: 'Use forward slashes in the file path',
	PATH_ABSOLUTE:
		'File path must be relative to the root of the repository, so it cannot start with a slash',
	PATH_PARENT: 'File path must not contain ".."',
	PATH_GIT_DIRECTORY: 'Files inside a .git directory cannot be patched',
	PATH_DIRECTORY: 'File path must name a file, not a directory',
} as const;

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
	SERVICE_PATCH_LIMITS,
	SERVICE_PATCH_MESSAGES,
} from '../constants/service-patch.constants';

const PATH_SEPARATOR = '/';
const CURRENT_DIRECTORY = '.';
const PARENT_DIRECTORY = '..';
const GIT_DIRECTORY = '.git';
const WINDOWS_SEPARATOR = '\\';
const CONTROL_CHARACTER_PATTERN = /\p{Cc}/u;

export function patchPathIssue(filePath: string): string | null {
	if (!filePath.trim()) return SERVICE_PATCH_MESSAGES.PATH_REQUIRED;
	if (
		new TextEncoder().encode(filePath).length >
		SERVICE_PATCH_LIMITS.MAXIMUM_PATH_BYTES
	) {
		return SERVICE_PATCH_MESSAGES.PATH_TOO_LONG;
	}
	if (CONTROL_CHARACTER_PATTERN.test(filePath)) {
		return SERVICE_PATCH_MESSAGES.PATH_CONTROL_CHARACTERS;
	}
	if (filePath.includes(WINDOWS_SEPARATOR)) {
		return SERVICE_PATCH_MESSAGES.PATH_BACKSLASH;
	}
	if (filePath.startsWith(PATH_SEPARATOR)) {
		return SERVICE_PATCH_MESSAGES.PATH_ABSOLUTE;
	}
	const names = filePath.split(PATH_SEPARATOR);
	if (names.includes(PARENT_DIRECTORY)) {
		return SERVICE_PATCH_MESSAGES.PATH_PARENT;
	}
	if (names.some((name) => name.toLowerCase() === GIT_DIRECTORY)) {
		return SERVICE_PATCH_MESSAGES.PATH_GIT_DIRECTORY;
	}
	const fileName = names.at(-1);
	return !fileName || fileName === CURRENT_DIRECTORY
		? SERVICE_PATCH_MESSAGES.PATH_DIRECTORY
		: null;
}

export function normalizedPatchPath(filePath: string): string {
	return filePath
		.split(PATH_SEPARATOR)
		.filter((name) => name && name !== CURRENT_DIRECTORY)
		.join(PATH_SEPARATOR);
}

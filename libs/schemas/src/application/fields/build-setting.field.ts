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

import * as z from 'zod';

const BUILD_PATH_PATTERN = /^([a-zA-Z0-9._@+/][a-zA-Z0-9._@+/-]*)?$/;
const BUILD_TOKEN_PATTERN = /^([a-zA-Z0-9][a-zA-Z0-9._-]*)?$/;
const PARENT_PATH_SEGMENT = '..';

export const buildPathField = z
	.string()
	.regex(BUILD_PATH_PATTERN, {
		error:
			"Path can only contain letters, numbers and . _ - @ + / (no spaces, no leading '-', no '..')",
	})
	.refine((value) => !value.split('/').includes(PARENT_PATH_SEGMENT), {
		error: "Path cannot contain '..'",
	});

export const buildTokenField = z.string().regex(BUILD_TOKEN_PATTERN, {
	error: 'Must contain only letters, numbers and . _ -',
});

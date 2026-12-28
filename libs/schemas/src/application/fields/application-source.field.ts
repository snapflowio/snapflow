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
import { APPLICATION_LIMITS } from '../constants/application.constants';

const ARCHIVE_HASH_PATTERN = /^[a-f0-9]{64}$/;

export const dockerfileContentField = z
	.string()
	.max(APPLICATION_LIMITS.DOCKERFILE_LENGTH)
	.refine((value) => value.trim() !== '', { error: 'Enter a Dockerfile' })
	.meta({
		description: 'Content of the Dockerfile',
		example: 'FROM nginx:alpine',
	});

const ROOT_ONLY_PATTERN = /^!?[./]*$/;

export const watchPathsField = z
	.array(
		z
			.string()
			.trim()
			.nonempty()
			.max(APPLICATION_LIMITS.WATCH_PATH_LENGTH)
			.refine((path) => !ROOT_ONLY_PATTERN.test(path), {
				error:
					'Enter a path inside the repository, such as apps/web/**. Use ** for the whole repository',
			})
	)
	.max(APPLICATION_LIMITS.WATCH_PATHS)
	.meta({
		description:
			'Glob patterns; a push deploys the application only when it changes a matching file. A directory matches everything inside it, and a pattern that starts with ! excludes files. Patterns apply in order, and the last one that matches a file decides.',
		example: ['apps/web/**'],
	});

export const dropArchiveHashField = z
	.string()
	.trim()
	.toLowerCase()
	.regex(ARCHIVE_HASH_PATTERN, {
		error: 'Enter the SHA-256 digest of the zip file in hexadecimal',
	})
	.meta({ description: 'SHA-256 digest of the zip file in hexadecimal' });

export const dropArchiveSizeField = z
	.int()
	.positive()
	.max(APPLICATION_LIMITS.DROP_ARCHIVE_BYTES)
	.meta({ description: 'Exact size of the zip file in bytes' });

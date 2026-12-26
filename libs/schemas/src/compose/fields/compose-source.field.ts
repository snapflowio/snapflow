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
import { buildPathField } from '../../application/fields/build-setting.field';
import { COMPOSE_LIMITS } from '../constants/compose.constants';

export const composeFileField = z
	.string()
	.max(COMPOSE_LIMITS.FILE_LENGTH)
	.refine((value) => value.trim() !== '', { error: 'Enter a Compose file' })
	.meta({
		description: 'Content of the Compose file',
		example: 'services:\n  web:\n    image: nginx:alpine\n',
	});

export const composePathField = buildPathField
	.refine((value) => value.trim() !== '', {
		error: 'Enter the path of the Compose file',
	})
	.refine((value) => value.length <= COMPOSE_LIMITS.PATH_LENGTH, {
		error: `Path must be at most ${COMPOSE_LIMITS.PATH_LENGTH} characters`,
	});

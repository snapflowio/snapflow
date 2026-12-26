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
import { DATABASE_PASSWORD_LIMITS } from '../constants/database-engine.constants';

const PRINTABLE_ASCII = /^[\x21-\x7e]+$/;

const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export const databasePassword = z
	.string()
	.min(DATABASE_PASSWORD_LIMITS.MINIMUM_LENGTH, {
		error: `Use at least ${DATABASE_PASSWORD_LIMITS.MINIMUM_LENGTH} characters`,
	})
	.max(DATABASE_PASSWORD_LIMITS.MAXIMUM_LENGTH, {
		error: `Use at most ${DATABASE_PASSWORD_LIMITS.MAXIMUM_LENGTH} characters`,
	})
	.regex(PRINTABLE_ASCII, {
		error: 'Use letters, digits and symbols without spaces or accents',
	});

export const databaseIdentifier = z.string().regex(SAFE_IDENTIFIER, {
	error:
		'Start with a letter or underscore, then use letters, digits, underscores and hyphens',
});

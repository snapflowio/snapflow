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
import { safeDisplayString } from '../../common/fields/string.field';
import { API_KEY_NAME_MAX_LENGTH } from './api-key.constants';

export const USER_NAME_MAX_LENGTH = 100;
export const ORGANIZATION_NAME_MAX_LENGTH = 100;
export const ORGANIZATION_SLUG_MAX_LENGTH = 64;
export const PASSKEY_NAME_MAX_LENGTH = 100;
export const ORGANIZATION_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const userNameSchema = safeDisplayString
	.min(1, 'Name is required')
	.max(
		USER_NAME_MAX_LENGTH,
		`Name must be ${USER_NAME_MAX_LENGTH} characters or fewer`
	);

export const organizationNameSchema = safeDisplayString
	.min(1, 'Organization name is required')
	.max(
		ORGANIZATION_NAME_MAX_LENGTH,
		`Name must be ${ORGANIZATION_NAME_MAX_LENGTH} characters or fewer`
	);

export const organizationSlugSchema = z
	.string()
	.min(1, 'Slug is required')
	.max(
		ORGANIZATION_SLUG_MAX_LENGTH,
		`Slug must be ${ORGANIZATION_SLUG_MAX_LENGTH} characters or fewer`
	)
	.regex(
		ORGANIZATION_SLUG_PATTERN,
		'Use lowercase letters, numbers and single hyphens between them'
	);

export const apiKeyNameSchema = safeDisplayString
	.min(1, 'Name is required')
	.max(
		API_KEY_NAME_MAX_LENGTH,
		`Name must be ${API_KEY_NAME_MAX_LENGTH} characters or fewer`
	);

export const passkeyNameSchema = safeDisplayString.max(
	PASSKEY_NAME_MAX_LENGTH,
	`Passkey name must be ${PASSKEY_NAME_MAX_LENGTH} characters or fewer`
);

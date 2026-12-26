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
import { isStaticOrganizationRole } from './organization-access-control';

export const ORGANIZATION_ROLE_NAME_MAX_LENGTH = 64;
export const ORGANIZATION_ROLE_DESCRIPTION_MAX_LENGTH = 255;
export const ORGANIZATION_ROLE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const organizationRoleNameSchema = z
	.string()
	.min(1, 'Name is required')
	.max(
		ORGANIZATION_ROLE_NAME_MAX_LENGTH,
		`Name must be ${ORGANIZATION_ROLE_NAME_MAX_LENGTH} characters or fewer`
	)
	.regex(
		ORGANIZATION_ROLE_NAME_PATTERN,
		'Use lowercase letters, numbers and single hyphens between them'
	)
	.refine(
		(name) => !isStaticOrganizationRole(name),
		'This name belongs to a built-in role'
	);

export const organizationRoleDescriptionSchema = z
	.string()
	.max(
		ORGANIZATION_ROLE_DESCRIPTION_MAX_LENGTH,
		`Description must be ${ORGANIZATION_ROLE_DESCRIPTION_MAX_LENGTH} characters or fewer`
	);

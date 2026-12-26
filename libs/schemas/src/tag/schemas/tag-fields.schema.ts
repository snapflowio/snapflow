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
import { resourceNameField } from '../../common/fields/name.field';

const TAG_NAME_MAX_LENGTH = 50;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

export const tagNameField = resourceNameField('Tag')
	.max(
		TAG_NAME_MAX_LENGTH,
		`Tag name can have at most ${TAG_NAME_MAX_LENGTH} characters`
	)
	.meta({
		description: 'Tag name, unique in the organization',
		example: 'backend',
	});

export const tagColorField = z
	.string()
	.regex(HEX_COLOR_PATTERN, 'Use a hex colour such as #3b82f6')
	.meta({ description: 'Display colour of the tag', example: '#7c3aed' });

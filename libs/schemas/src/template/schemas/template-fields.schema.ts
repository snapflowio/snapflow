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
import { safeDisplayString } from '../../common/fields/string.field.js';
import { NETWORKING_INPUT_LIMITS } from '../../networking/constants/networking.constants.js';
import {
	TEMPLATE_ENV_NAME_PATTERN,
	TEMPLATE_EXPOSURE_NAME_PATTERN,
	TEMPLATE_ID_PATTERN,
	TEMPLATE_IDENTIFIER_PATTERN,
	TEMPLATE_LIMITS,
	TEMPLATE_RESERVED_ENV_PREFIX,
	TEMPLATE_VERSION_KEY_PATTERN,
} from '../constants/template.constants.js';

export const templateIdSchema = z.string().regex(TEMPLATE_ID_PATTERN);

export const templateVersionKeySchema = z
	.string()
	.regex(TEMPLATE_VERSION_KEY_PATTERN);

export const templateIdentifierSchema = z
	.string()
	.regex(TEMPLATE_IDENTIFIER_PATTERN);

export const templateExposureNameSchema = z
	.string()
	.regex(TEMPLATE_EXPOSURE_NAME_PATTERN);

export const templateLabelSchema = safeDisplayString
	.min(1)
	.max(TEMPLATE_LIMITS.labelLength);

export const templateHelpSchema = safeDisplayString
	.min(1)
	.max(TEMPLATE_LIMITS.helpLength);

export const templatePortSchema = z
	.int()
	.min(NETWORKING_INPUT_LIMITS.minimumPort)
	.max(NETWORKING_INPUT_LIMITS.maximumPort);

export const templateEnvNameSchema = z
	.string()
	.regex(TEMPLATE_ENV_NAME_PATTERN);

export function isReservedTemplateEnvName(name: string): boolean {
	return name.toUpperCase().startsWith(TEMPLATE_RESERVED_ENV_PREFIX);
}

export function boundedPositiveInteger(maximum: number) {
	return z.int().min(1).max(maximum);
}

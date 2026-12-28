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
import { displayName } from '../../common/fields/string.field';
import {
	REGISTRY_URL_MESSAGE,
	REGISTRY_URL_PATTERN,
} from '../constants/registry.constants';

export const registryNameField = displayName.min(1, 'Name is required');

export const registryHostField = z
	.string()
	.trim()
	.refine(
		(value) => value === '' || REGISTRY_URL_PATTERN.test(value),
		REGISTRY_URL_MESSAGE
	);

export const registryUsernameField = z
	.string()
	.trim()
	.min(1, 'Username is required');

export const registryImagePrefixField = z.string().trim().nullable().optional();

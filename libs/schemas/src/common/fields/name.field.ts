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

const RESOURCE_NAME_PATTERN =
	/^[\p{L}\p{N}_-](?:[\p{L}\p{N}\s_.-]*[\p{L}\p{N}_-])?$/u;

export function resourceNameField(label: string) {
	return z
		.string()
		.trim()
		.min(1, `${label} name is required`)
		.regex(
			RESOURCE_NAME_PATTERN,
			`${label} name must start and end with a letter, number, hyphen or underscore. Spaces are allowed in between.`
		);
}

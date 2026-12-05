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
import {
	CONTROL_CHARACTER_PATTERN,
	EMBEDDED_URL_PATTERN,
	HTML_TAG_PATTERN,
} from '../constants/string-patterns.constants.js';

export function isSafeDisplayString(value: string): boolean {
	return (
		!HTML_TAG_PATTERN.test(value) &&
		!EMBEDDED_URL_PATTERN.test(value) &&
		!CONTROL_CHARACTER_PATTERN.test(value)
	);
}

export const safeDisplayString = z.refine<string>(isSafeDisplayString, {
	message: 'Must not contain HTML tags, URLs, or control characters',
});

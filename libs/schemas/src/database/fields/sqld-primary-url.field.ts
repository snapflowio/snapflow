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
import { HTTP_PROTOCOL_PATTERN } from '../../common/constants/string-patterns.constants';

export const SQLD_PRIMARY_URL_MESSAGE = {
	URL: 'Enter the URL of the primary, starting with http:// or https://',
	CREDENTIALS: 'Leave the credentials out of the URL',
} as const;

function hasNoCredentials(url: string): boolean {
	const { username, password } = new URL(url);
	return !username && !password;
}

export const sqldPrimaryUrlField = z
	.url({
		protocol: HTTP_PROTOCOL_PATTERN,
		error: SQLD_PRIMARY_URL_MESSAGE.URL,
		abort: true,
	})
	.refine(hasNoCredentials, { error: SQLD_PRIMARY_URL_MESSAGE.CREDENTIALS });

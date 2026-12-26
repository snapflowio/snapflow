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

export const ALLOW_LIST_SEPARATOR = ',';
const DOMAIN_ROOT_SUFFIX = '.';
const HOSTNAME = z.hostname();

export function splitAllowList(value: string): string[] {
	return value
		.split(ALLOW_LIST_SEPARATOR)
		.map((entry) => entry.trim())
		.filter((entry) => entry !== '');
}

export function canonicalAllowListDomain(entry: string): string {
	return (
		entry.endsWith(DOMAIN_ROOT_SUFFIX)
			? entry.slice(0, -DOMAIN_ROOT_SUFFIX.length)
			: entry
	).toLowerCase();
}

export function isAllowListDomain(entry: string): boolean {
	return HOSTNAME.safeParse(canonicalAllowListDomain(entry)).success;
}

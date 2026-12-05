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
	DEFAULT_PAGE_LIMIT,
	MAXIMUM_PAGE_LIMIT,
	MAXIMUM_SEARCH_QUERY_LENGTH,
	MINIMUM_PAGE_LIMIT,
} from '../constants/query-limits.constants.js';

export const queryDateTime = z.codec(
	z.iso.datetime({ offset: true }),
	z.date(),
	{
		decode: (value) => new Date(value),
		encode: (date) => date.toISOString(),
	}
);

export function queryArray<Item extends z.ZodType>(item: Item) {
	return z.preprocess((value) => {
		if (value === undefined || value === '') return undefined;
		return Array.isArray(value) ? value : [value];
	}, z.array(item).optional());
}

interface PageLimitBounds {
	readonly defaultLimit: number;
	readonly maximumLimit: number;
}

const DEFAULT_PAGE_LIMIT_BOUNDS: PageLimitBounds = {
	defaultLimit: DEFAULT_PAGE_LIMIT,
	maximumLimit: MAXIMUM_PAGE_LIMIT,
};

export function pageLimit({
	defaultLimit,
	maximumLimit,
}: PageLimitBounds = DEFAULT_PAGE_LIMIT_BOUNDS) {
	return z.coerce
		.number()
		.check(z.int())
		.min(MINIMUM_PAGE_LIMIT)
		.max(maximumLimit)
		.default(defaultLimit)
		.meta({ description: 'Number of results per page' });
}

export function searchQuery(description: string) {
	return z
		.string()
		.nonempty()
		.max(MAXIMUM_SEARCH_QUERY_LENGTH)
		.optional()
		.meta({ description });
}

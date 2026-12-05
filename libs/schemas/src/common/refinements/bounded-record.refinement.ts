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

export interface BoundedRecordLimits<Value extends z.ZodType> {
	maximumEntries: number;
	maximumKeyLength: number;
	keyPattern?: RegExp;
	value: Value;
}

export function boundedRecord<Value extends z.ZodType>({
	maximumEntries,
	maximumKeyLength,
	keyPattern,
	value,
}: BoundedRecordLimits<Value>) {
	const key = z.string().min(1).max(maximumKeyLength);
	return z
		.record(keyPattern ? key.regex(keyPattern) : key, value)
		.refine((record) => Object.keys(record).length <= maximumEntries, {
			message: `Must have at most ${maximumEntries} entries`,
		});
}

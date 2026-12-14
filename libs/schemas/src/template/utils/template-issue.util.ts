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

export type TemplateIssuePath = readonly PropertyKey[];

export type TemplateIssueReporter = (
	path: TemplateIssuePath,
	message: string
) => void;

export function reportDuplicates<Item>(
	items: readonly Item[],
	key: (item: Item) => string,
	pathOf: (index: number) => TemplateIssuePath,
	report: TemplateIssueReporter,
	what: string
): void {
	const seen = new Set<string>();
	items.forEach((item, index) => {
		const value = key(item);
		if (seen.has(value)) {
			report(pathOf(index), `Duplicate ${what} "${value}"`);
		}
		seen.add(value);
	});
}

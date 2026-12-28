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

import { DERIVED_HOST_PATTERN } from './template.constants';

export interface HostTexts {
	envs: string[];
	contents: string[];
	hosts: string[];
}

function derivedHostPattern(generatedHosts: readonly string[]): RegExp {
	const hosts = [...new Set(generatedHosts)]
		.sort((left, right) => right.length - left.length)
		.map(RegExp.escape)
		.join('|');
	return new RegExp(
		`${DERIVED_HOST_PATTERN.BEFORE}${DERIVED_HOST_PATTERN.PREFIX}[.-](?:${hosts})${DERIVED_HOST_PATTERN.AFTER}`,
		'g'
	);
}

export async function flattenDerivedHosts(
	texts: HostTexts,
	generatedHosts: readonly string[],
	generateDomain: () => string | Promise<string>
): Promise<HostTexts> {
	if (generatedHosts.length === 0) return texts;
	const pattern = derivedHostPattern(generatedHosts);
	const all = [...texts.envs, ...texts.contents, ...texts.hosts];
	const flattened = new Map<string, string>();
	for (const text of all) {
		for (const [derived] of text.matchAll(pattern)) {
			if (!flattened.has(derived)) {
				flattened.set(derived, await generateDomain());
			}
		}
	}
	if (flattened.size === 0) return texts;
	const flatten = (text: string) =>
		text.replace(pattern, (derived) => flattened.get(derived) ?? derived);
	return {
		envs: texts.envs.map(flatten),
		contents: texts.contents.map(flatten),
		hosts: texts.hosts.map(flatten),
	};
}

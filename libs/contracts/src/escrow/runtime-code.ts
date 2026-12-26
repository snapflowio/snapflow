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

import { type Hex, hexToBytes, keccak256 } from 'viem';

export type ImmutableRange = {
	readonly start: number;
	readonly length: number;
};

export function runtimeCodeHash(
	code: Hex,
	immutableRanges: readonly ImmutableRange[]
): Hex {
	const bytes = hexToBytes(code);
	for (const { start, length } of immutableRanges) {
		bytes.fill(0, start, start + length);
	}
	return keccak256(bytes);
}

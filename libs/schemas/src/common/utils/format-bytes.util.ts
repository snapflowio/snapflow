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

import { BYTES_PER_KIB } from '../constants/byte.constants';

const BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB'] as const;
const BASE_UNIT_INDEX = 0;
const WHOLE_VALUE_THRESHOLD = 10;
const SMALL_VALUE_FRACTION_DIGITS = 1;
const PER_SECOND_SUFFIX = '/s';

function roundForUnit(value: number, unitIndex: number): number {
	const fractionDigits =
		unitIndex === BASE_UNIT_INDEX || value >= WHOLE_VALUE_THRESHOLD
			? 0
			: SMALL_VALUE_FRACTION_DIGITS;
	return Number(value.toFixed(fractionDigits));
}

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes)) return `${bytes} ${BYTE_UNITS[BASE_UNIT_INDEX]}`;
	let value = bytes;
	let unitIndex = BASE_UNIT_INDEX;
	let rounded = roundForUnit(value, unitIndex);
	while (rounded >= BYTES_PER_KIB && unitIndex < BYTE_UNITS.length - 1) {
		value /= BYTES_PER_KIB;
		unitIndex += 1;
		rounded = roundForUnit(value, unitIndex);
	}
	return `${rounded} ${BYTE_UNITS[unitIndex]}`;
}

export function formatByteRate(bytesPerSecond: number): string {
	return `${formatBytes(bytesPerSecond)}${PER_SECOND_SUFFIX}`;
}

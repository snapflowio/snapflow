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
import { DISPLAY_NAME_MAX_LENGTH } from '../constants/display-name.constants';
import {
	DECIMAL_STRING_PATTERN,
	ETHEREUM_ADDRESS_PATTERN,
	HEX_PREFIX,
	HTTP_PROTOCOL_PATTERN,
	SEMVER_PATTERN,
} from '../constants/string-patterns.constants';
import { isSafeDisplayString } from '../utils/safe-display-string.util';

type HexString = `${typeof HEX_PREFIX}${string}`;

function isHexString(value: string): value is HexString {
	return value.startsWith(HEX_PREFIX);
}

export function hexString(pattern: RegExp) {
	return z.string().regex(pattern, { abort: true }).refine(isHexString);
}

export const ethereumAddress = hexString(ETHEREUM_ADDRESS_PATTERN);

export const decimalString = z.string().regex(DECIMAL_STRING_PATTERN);

export const positiveDecimalString = z
	.string()
	.regex(DECIMAL_STRING_PATTERN, { abort: true })
	.refine((value) => BigInt(value) > 0n, { error: 'Must be more than zero' });

export const semver = z.string().regex(SEMVER_PATTERN);

export const httpProtocolUrl = z.url({ protocol: HTTP_PROTOCOL_PATTERN });

export const safeDisplayString = z.string().trim().refine(isSafeDisplayString, {
	error: 'Must not contain HTML tags, URLs, or control characters',
});

export const displayName = safeDisplayString.max(DISPLAY_NAME_MAX_LENGTH, {
	error: `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters`,
});

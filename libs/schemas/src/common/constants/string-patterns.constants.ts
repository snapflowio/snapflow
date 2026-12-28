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

export const DECIMAL_STRING_PATTERN = /^\d+$/;

export const HEX_PREFIX = '0x';

export const HTTP_PROTOCOL_PATTERN = /^https?$/;

const ETHEREUM_ADDRESS_HEX_DIGITS = 40;

export const ETHEREUM_ADDRESS_PATTERN = new RegExp(
	`^${HEX_PREFIX}[0-9a-fA-F]{${ETHEREUM_ADDRESS_HEX_DIGITS}}$`
);

export const SEMVER_PATTERN =
	/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export const HTML_TAG_PATTERN = /<[a-zA-Z/][^>]*>?/;

export const EMBEDDED_URL_PATTERN =
	/https?:\/\/|ftps?:\/\/|sftp:\/\/|ssh:\/\/|wss?:\/\/|file:\/\/|ldaps?:\/\/|javascript:|data:|mailto:|tel:|www\./i;

// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are precisely what this pattern rejects.
export const CONTROL_CHARACTER_PATTERN = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

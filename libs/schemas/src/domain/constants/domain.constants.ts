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

export const DOMAIN_DEFAULTS = {
	PORT: 3_000,
	PATH: '/',
	INTERNAL_PATH: '/',
	HTTPS: true,
	STRIP_PATH: false,
	NO_INDEX: false,
} as const;

export const DOMAIN_LIMITS = {
	MAXIMUM_HOST_LENGTH: 253,
	MAXIMUM_PATH_LENGTH: 2_048,
	MAXIMUM_DOMAINS_PER_SERVICE: 32,
	MINIMUM_PORT: 1,
	MAXIMUM_PORT: 65_535,
} as const;

export const GENERATED_DOMAIN = {
	HASH_BYTES: 3,
	SEPARATOR: '-',
} as const;

export const VALID_HOSTNAME_PATTERN =
	/^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

export const DOMAIN_PATH_PATTERN = /^(\/[^`\s$]*)?$/;

export const DOMAIN_MESSAGES = {
	HOST_REQUIRED: 'Add a hostname',
	HOST_SPACES: 'Domain name cannot have leading or trailing spaces',
	HOST_INVALID:
		'Invalid domain name. Use only letters, numbers, hyphens and dots (e.g. example.com). Underscores are not allowed.',
	PATH_INVALID:
		"Path must start with '/' and cannot contain spaces, backticks or '$'",
	PATH_ROUTE_INVALID:
		"Path cannot start with '//' or contain '\\', '?', '#', '%' or control characters",
	PORT_MINIMUM: 'Port must be at least 1',
	PORT_MAXIMUM: 'Port must be 65535 or below',
	STRIP_PATH:
		"Strip path can only be enabled when a path other than '/' is specified",
	INTERNAL_PATH: "Internal path must start with '/'",
} as const;

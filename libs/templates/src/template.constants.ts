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

export const BLUEPRINT_FILES = {
	COMPOSE: 'docker-compose.yml',
	TEMPLATE: 'template.toml',
	META: 'meta.json',
	INSTRUCTIONS: 'instructions.md',
} as const;

export const BLUEPRINTS_DIRECTORY_NAME = 'blueprints';

export const BLUEPRINT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

export const LOGO_FILE_PATTERN = /^[^./\\][^/\\]*$/;

export const LOGO_ASPECT_RATIO = { MIN: 0.6, MAX: 1.6 } as const;

export const LOGO_MIN_RASTER_SIDE_PIXELS = 64;

export const SVG_LOGO = {
	EXTENSION: '.svg',
	ROOT_ELEMENT: 'svg',
	SCRIPT_ELEMENT: 'script',
	STYLE_ELEMENT: 'style',
	LINK_ATTRIBUTE: 'href',
	VIEW_BOX_ATTRIBUTE: 'viewBox',
	VIEW_BOX_VALUES: 4,
	VIEW_BOX_SEPARATOR: /[\s,]+/,
	STYLESHEET_INSTRUCTION: 'xml-stylesheet',
	EVENT_HANDLER_PATTERN: /^on/i,
	LOCAL_REFERENCE_PATTERN: /^\s*(?:#|data:)/i,
	CSS_URL_PATTERN: /url\(\s*(['"]?)(.*?)\1\s*\)/gi,
	CSS_IMPORT_PATTERN: /@import\b/i,
	ENTITY_PATTERN: /<!ENTITY\b/i,
} as const;

export const HELPER_DEFAULTS = {
	PASSWORD_LENGTH: 16,
	BASE64_BYTES: 32,
	HASH_LENGTH: 8,
	JWT_SECRET_BYTES: 32,
} as const;

export const PASSWORD_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export const RANDOM_PORT_RANGE = { MIN: 1024, MAX_EXCLUSIVE: 65_536 } as const;

export const NETWORK_PORT_RANGE = { MIN: 1, MAX: 65_535 } as const;

export const JWT_DEFAULTS = {
	ALGORITHM: 'HS256',
	TYPE: 'JWT',
	ISSUER: 'snapflow',
	EXPIRES_AT: '2030-01-01T00:00:00Z',
	LENGTH_PATTERN: /^\d{1,3}$/,
} as const;

export const MILLISECONDS_PER_SECOND = 1000;

export const USERNAME_SUFFIX_RANGE = { MIN: 10, MAX_EXCLUSIVE: 100 } as const;

export const EMAIL_DOMAIN = 'example.com';

export const PLACEHOLDER = { OPEN: '${', CLOSE: '}' } as const;

export const COMPOSE_INTERPOLATION_PATTERN =
	/^[A-Za-z_][A-Za-z0-9_]*(:?[-?+])/s;

export const EMOJI_PATTERN = /(?![©®™])\p{Extended_Pictographic}/u;

export const GARBLED_TEXT_PATTERN =
	/[\u00C2-\u00F4][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2122]/u;

export const DERIVED_HOST_PATTERN = {
	BEFORE: '(?<![A-Za-z0-9.-])',
	PREFIX:
		'[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*',
	AFTER: '(?![A-Za-z0-9-]|\\.[A-Za-z0-9])',
} as const;

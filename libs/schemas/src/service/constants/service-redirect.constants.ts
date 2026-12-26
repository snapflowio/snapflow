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

import { RedirectPreset } from '../enums/redirect-preset.enum';

export const SERVICE_REDIRECT_LIMITS = {
	MAXIMUM_REDIRECTS_PER_SERVICE: 32,
	MAXIMUM_REGEX_LENGTH: 1_024,
	MAXIMUM_REPLACEMENT_LENGTH: 2_048,
} as const;

export const SERVICE_REDIRECT_DEFAULTS = {
	PERMANENT: false,
} as const;

export const SERVICE_REDIRECT_MESSAGES = {
	REGEX_INVALID:
		'The regex is not valid RE2 syntax, which has no lookarounds or backreferences',
} as const;

export const REDIRECT_PRESETS = {
	[RedirectPreset.TO_WWW]: {
		label: 'Redirect to www',
		regex: '^https?://(?:www\\.)?(.+)',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: ${1} is the redirect group reference the edge expands, not a template placeholder.
		replacement: 'https://www.${1}',
		permanent: true,
	},
	[RedirectPreset.TO_NON_WWW]: {
		label: 'Redirect to non-www',
		regex: '^https?://www\\.(.+)',
		// biome-ignore lint/suspicious/noTemplateCurlyInString: ${1} is the redirect group reference the edge expands, not a template placeholder.
		replacement: 'https://${1}',
		permanent: true,
	},
} as const satisfies Record<
	RedirectPreset,
	{ label: string; regex: string; replacement: string; permanent: boolean }
>;

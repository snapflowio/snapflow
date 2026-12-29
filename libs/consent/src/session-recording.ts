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

import type { PostHogConfig } from 'posthog-js/dist/module.no-external.js';

const MASK = '****';
const BLOCKED_ELEMENTS = [
	'audio',
	'canvas',
	'embed',
	'iframe',
	'img',
	'input[type="checkbox"]',
	'input[type="radio"]',
	'object',
	'video',
] as const;
const LAYOUT_ATTRIBUTES: ReadonlySet<string> = new Set([
	'_csstext',
	'aria-busy',
	'aria-checked',
	'aria-current',
	'aria-disabled',
	'aria-expanded',
	'aria-hidden',
	'aria-invalid',
	'aria-pressed',
	'aria-selected',
	'class',
	'clip-rule',
	'cols',
	'colspan',
	'cx',
	'cy',
	'd',
	'data-align',
	'data-disabled',
	'data-highlighted',
	'data-orientation',
	'data-selected',
	'data-side',
	'data-state',
	'dir',
	'disabled',
	'fill',
	'fill-opacity',
	'fill-rule',
	'height',
	'hidden',
	'inert',
	'opacity',
	'open',
	'points',
	'preserveaspectratio',
	'r',
	'rel',
	'role',
	'rows',
	'rowspan',
	'rr_height',
	'rr_width',
	'rx',
	'ry',
	'shape-rendering',
	'stroke',
	'stroke-linecap',
	'stroke-linejoin',
	'stroke-opacity',
	'stroke-width',
	'style',
	'transform',
	'type',
	'viewbox',
	'width',
	'x',
	'x1',
	'x2',
	'y',
	'y1',
	'y2',
]);

function maskValue(value: string): string {
	return value === '' ? value : MASK;
}

function maskAttribute(name: string, value: string): string {
	return LAYOUT_ATTRIBUTES.has(name.toLowerCase()) ? value : maskValue(value);
}

function withoutQuery(address: string): string {
	const url = new URL(address, window.location.origin);
	return `${url.origin}${url.pathname}`;
}

export const PRIVATE_SESSION_RECORDING = {
	enable_recording_console_log: false,
	capture_performance: false,
	session_recording: {
		maskAllInputs: true,
		maskInputFn: maskValue,
		maskTextSelector: '*',
		maskAttributeFn: maskAttribute,
		blockSelector: BLOCKED_ELEMENTS.join(','),
		captureCanvas: { recordCanvas: false },
		recordCrossOriginIframes: false,
		recordHeaders: false,
		recordBody: false,
		maskCapturedNetworkRequestFn: (request) => ({
			...request,
			...(request.name && { name: withoutQuery(request.name) }),
		}),
	},
} as const satisfies Partial<PostHogConfig>;

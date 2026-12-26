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

export const WEBHOOK_ENDPOINT_LIMITS = {
	URL_MAX_LENGTH: 2_048,
	DESCRIPTION_MAX_LENGTH: 512,
} as const;

export const WEBHOOK_RESPONSE_CLASSES = [
	'2xx',
	'3xx',
	'4xx',
	'5xx',
	'none',
] as const;

export type WebhookResponseClass = (typeof WEBHOOK_RESPONSE_CLASSES)[number];

export const WEBHOOK_NO_RESPONSE_CLASS = 'none' satisfies WebhookResponseClass;

export const WEBHOOK_RESPONSE_STATUS_RANGES = {
	'2xx': { minimum: 200, below: 300 },
	'3xx': { minimum: 300, below: 400 },
	'4xx': { minimum: 400, below: 500 },
	'5xx': { minimum: 500, below: 600 },
} as const satisfies Record<
	Exclude<WebhookResponseClass, typeof WEBHOOK_NO_RESPONSE_CLASS>,
	{ minimum: number; below: number }
>;

export const WEBHOOK_SECRET_PREFIX = 'whsec_';
export const WEBHOOK_SECRET_ENCODING = 'base64';
export const WEBHOOK_SIGNATURE_SEPARATOR = ' ';
export const WEBHOOK_SIGNATURE_VERSION = 'v1';
export const WEBHOOK_SIGNATURE_VERSION_SEPARATOR = ',';
export const WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS = 300;
export const WEBHOOK_HEADER = {
	ID: 'webhook-id',
	TIMESTAMP: 'webhook-timestamp',
	SIGNATURE: 'webhook-signature',
	CONTENT_TYPE: 'content-type',
	USER_AGENT: 'user-agent',
} as const;

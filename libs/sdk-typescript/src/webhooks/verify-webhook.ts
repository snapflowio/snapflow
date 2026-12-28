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

import { WebhookEventType } from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	WEBHOOK_HEADER,
	WEBHOOK_SECRET_PREFIX,
	WEBHOOK_SIGNATURE_SEPARATOR,
	WEBHOOK_SIGNATURE_VERSION,
	WEBHOOK_SIGNATURE_VERSION_SEPARATOR,
	WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
} from '@snapflow/schemas/webhook/constants/webhook.constants';
import { SdkErrorCode } from '../errors/error-catalog';
import { SnapflowWebhookVerificationError } from '../errors/snapflow-error';
import { isRecord } from '../utils/record';

const HMAC_ALGORITHM = { name: 'HMAC', hash: 'SHA-256' } as const;
const SIGNED_CONTENT_SEPARATOR = '.';

export interface WebhookEvent {
	type: WebhookEventType;
	timestamp: string;
	data: Record<string, unknown>;
}

export type WebhookHeaders =
	| Headers
	| Record<string, string | string[] | undefined>;

export interface VerifyWebhookOptions {
	toleranceSeconds?: number;
}

function headerValue(headers: WebhookHeaders, name: string): string {
	const value =
		headers instanceof Headers
			? headers.get(name)
			: (headers[name] ??
				Object.entries(headers).find(
					([key]) => key.toLowerCase() === name
				)?.[1]);
	const single = Array.isArray(value) ? value[0] : value;
	if (!single) {
		throw new SnapflowWebhookVerificationError(
			`The webhook request has no ${name} header`,
			{ code: SdkErrorCode.WEBHOOK_SIGNATURE_INVALID }
		);
	}
	return single;
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> | undefined {
	try {
		return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
	} catch {
		return undefined;
	}
}

async function signingKey(secret: string): Promise<CryptoKey> {
	const encoded = secret.startsWith(WEBHOOK_SECRET_PREFIX)
		? secret.slice(WEBHOOK_SECRET_PREFIX.length)
		: secret;
	const keyBytes = decodeBase64(encoded);
	if (!keyBytes?.length) {
		throw new SnapflowWebhookVerificationError(
			'The webhook secret is not valid base64',
			{ code: SdkErrorCode.WEBHOOK_SIGNATURE_INVALID }
		);
	}
	return globalThis.crypto.subtle.importKey(
		'raw',
		keyBytes,
		HMAC_ALGORITHM,
		false,
		['verify']
	);
}

function assertFresh(timestamp: string, toleranceSeconds: number): void {
	const sentAt = Number(timestamp);
	const nowSeconds = Date.now() / MILLISECONDS_PER_SECOND;
	if (
		!Number.isInteger(sentAt) ||
		Math.abs(nowSeconds - sentAt) > toleranceSeconds
	) {
		throw new SnapflowWebhookVerificationError(
			`The webhook timestamp ${timestamp} is more than ${toleranceSeconds} seconds away from now`,
			{ code: SdkErrorCode.WEBHOOK_TIMESTAMP_OUT_OF_RANGE }
		);
	}
}

function candidateSignatures(header: string): Uint8Array<ArrayBuffer>[] {
	return header
		.split(WEBHOOK_SIGNATURE_SEPARATOR)
		.map((entry) => entry.split(WEBHOOK_SIGNATURE_VERSION_SEPARATOR))
		.filter(
			(parts): parts is [string, string] =>
				parts.length === 2 && parts[0] === WEBHOOK_SIGNATURE_VERSION
		)
		.map(([, signature]) => decodeBase64(signature))
		.filter((signature) => signature !== undefined);
}

const EVENT_TYPES: ReadonlySet<unknown> = new Set(
	Object.values(WebhookEventType)
);

function isEventType(value: unknown): value is WebhookEventType {
	return EVENT_TYPES.has(value);
}

function parseEvent(body: string): WebhookEvent {
	const event: unknown = JSON.parse(body);
	if (isRecord(event)) {
		const { type, timestamp, data } = event;
		if (isEventType(type) && typeof timestamp === 'string' && isRecord(data)) {
			return { type, timestamp, data };
		}
	}
	throw new SnapflowWebhookVerificationError(
		'The webhook body is not a Snapflow event',
		{ code: SdkErrorCode.WEBHOOK_SIGNATURE_INVALID }
	);
}

export async function verifyWebhook(
	payload: string | Uint8Array,
	headers: WebhookHeaders,
	secret: string,
	{
		toleranceSeconds = WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
	}: VerifyWebhookOptions = {}
): Promise<WebhookEvent> {
	if (typeof payload !== 'string' && !(payload instanceof Uint8Array)) {
		throw new SnapflowWebhookVerificationError(
			'Pass the raw webhook body as a string or bytes, not a parsed object',
			{ code: SdkErrorCode.WEBHOOK_SIGNATURE_INVALID }
		);
	}
	const id = headerValue(headers, WEBHOOK_HEADER.ID);
	const timestamp = headerValue(headers, WEBHOOK_HEADER.TIMESTAMP);
	const signatures = candidateSignatures(
		headerValue(headers, WEBHOOK_HEADER.SIGNATURE)
	);
	assertFresh(timestamp, toleranceSeconds);
	const body =
		typeof payload === 'string' ? payload : new TextDecoder().decode(payload);
	const signedContent = new TextEncoder().encode(
		[id, timestamp, body].join(SIGNED_CONTENT_SEPARATOR)
	);
	const key = await signingKey(secret);
	const results = await Promise.all(
		signatures.map((signature) =>
			globalThis.crypto.subtle.verify(
				HMAC_ALGORITHM,
				key,
				signature,
				signedContent
			)
		)
	);
	if (!results.includes(true)) {
		throw new SnapflowWebhookVerificationError(
			'No webhook signature matches the secret',
			{ code: SdkErrorCode.WEBHOOK_SIGNATURE_INVALID }
		);
	}
	return parseEvent(body);
}

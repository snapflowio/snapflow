/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import { OutboundResponseSizeError } from '../exceptions/outbound-response-size.exception';
import type { OutboundResponse } from '../types/outbound.types';
import type { OutboundHttpClient } from './outbound-http-client.util';

export type OutboundFetch = (
	input: string | URL | Request,
	init?: RequestInit
) => Promise<Response>;

const BODYLESS_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.NO_CONTENT,
	HttpStatus.RESET_CONTENT,
	HttpStatus.NOT_MODIFIED,
]);

const MANUAL_REDIRECT: RequestRedirect = 'manual';

function responseHeaders(headers: OutboundResponse['headers']): Headers {
	const result = new Headers();
	for (const [name, value] of Object.entries(headers)) {
		for (const item of [value ?? []].flat()) result.append(name, item);
	}
	return result;
}

export function outboundFetch(
	client: OutboundHttpClient,
	maximumBytes: number
): OutboundFetch {
	return async (input, init) => {
		const request = new Request(input, init);
		const body = Buffer.from(await request.arrayBuffer());
		const response = await client.request({
			url: request.url,
			method: request.method,
			headers: Object.fromEntries(request.headers),
			...(body.byteLength > 0 && { body }),
			...(request.redirect === MANUAL_REDIRECT && { maxRedirects: 0 }),
			maxResponseBytes: maximumBytes,
		});
		if (response.truncated) throw new OutboundResponseSizeError(maximumBytes);
		return new Response(
			BODYLESS_STATUSES.has(response.status)
				? null
				: new Uint8Array(response.body),
			{
				status: response.status,
				headers: responseHeaders(response.headers),
			}
		);
	};
}

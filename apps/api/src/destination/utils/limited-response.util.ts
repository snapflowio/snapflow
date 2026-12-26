/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addAbortSignal, pipeline, Readable, Transform } from 'node:stream';
import type { S3Client } from '@aws-sdk/client-s3';
import { DESTINATION_REQUEST } from '../constants/destination.constants';

const RESPONSE_LIMIT_MIDDLEWARE = 'limitDestinationResponse';

const RESPONSE_TOO_LARGE = 'the endpoint sent a response that is too large';

function byteLimit(maximumBytes: number): Transform {
	let received = 0;
	return new Transform({
		transform(chunk: Buffer, _encoding, callback) {
			received += chunk.byteLength;
			if (received > maximumBytes) callback(new Error(RESPONSE_TOO_LARGE));
			else callback(null, chunk);
		},
	});
}

function limited(body: Readable): Readable {
	return addAbortSignal(
		AbortSignal.timeout(DESTINATION_REQUEST.BODY_TIMEOUT_MILLISECONDS),
		pipeline(
			body,
			byteLimit(DESTINATION_REQUEST.MAXIMUM_RESPONSE_BYTES),
			() => undefined
		)
	);
}

export function limitResponses(client: S3Client): void {
	client.middlewareStack.add(
		(next) => async (args) => {
			const result = await next(args);
			const { response } = result;
			if (
				typeof response === 'object' &&
				response !== null &&
				'body' in response &&
				response.body instanceof Readable
			) {
				response.body = limited(response.body);
			}
			return result;
		},
		{ step: 'deserialize', priority: 'low', name: RESPONSE_LIMIT_MIDDLEWARE }
	);
}

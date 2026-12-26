/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Readable } from 'node:stream';

export interface LimitedBody {
	body: Buffer;
	truncated: boolean;
}

export async function readLimitedBody(
	stream: Readable,
	maximumBytes: number
): Promise<LimitedBody> {
	const chunks: Buffer[] = [];
	let size = 0;
	try {
		for await (const chunk of stream) {
			const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
			chunks.push(buffer);
			size += buffer.byteLength;
			if (size > maximumBytes) break;
		}
	} finally {
		stream.destroy();
	}
	return {
		body: Buffer.concat(chunks).subarray(0, maximumBytes),
		truncated: size > maximumBytes,
	};
}

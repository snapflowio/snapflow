/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { LOG_LINE_SEPARATOR } from '@snapflow/schemas/log/constants/log.constants';
import * as z from 'zod';
import { MAXIMUM_DECODED_LOG_CHUNK_BYTES } from '../constants/log.constants';

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

const logRecordSchema = z.object({
	seq: z.int().min(1),
	time: offsetDateTime,
	data: z.string(),
});

export type LogRecordEntry = z.output<typeof logRecordSchema>;

export function encodeLogChunk(
	records: readonly LogRecordEntry[]
): Promise<Buffer> {
	const body = records
		.map((record) => JSON.stringify(record) + LOG_LINE_SEPARATOR)
		.join('');
	return gzipAsync(body);
}

export async function inflateLogChunk(
	body: Uint8Array,
	compressed: boolean
): Promise<Buffer> {
	return compressed
		? gunzipAsync(body, { maxOutputLength: MAXIMUM_DECODED_LOG_CHUNK_BYTES })
		: Buffer.from(body);
}

export function parseLogChunk(content: Buffer): LogRecordEntry[] {
	return content
		.toString('utf8')
		.split(LOG_LINE_SEPARATOR)
		.filter((line) => line.length > 0)
		.map((line) => logRecordSchema.parse(JSON.parse(line)));
}

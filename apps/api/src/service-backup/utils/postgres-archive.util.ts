/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const ARCHIVE_MAGIC = 'PGDMP';
const VERSION_OFFSET = ARCHIVE_MAGIC.length;
const VERSION_BYTES = 3;
const INTEGER_SIZE_OFFSET = VERSION_OFFSET + VERSION_BYTES;
const FORMAT_BYTES = 3;
const HEADER_BYTES = INTEGER_SIZE_OFFSET + FORMAT_BYTES;
const COMPRESSION_BYTE_VERSION = 15;
const CREATION_TIME_FIELDS = 7;

export function isPostgresArchive(start: Buffer): boolean {
	return start.toString('latin1', 0, ARCHIVE_MAGIC.length) === ARCHIVE_MAGIC;
}

export function postgresArchiveServerVersion(start: Buffer): string | null {
	if (start.length <= HEADER_BYTES) return null;
	const integerBytes = start[INTEGER_SIZE_OFFSET] + 1;
	const compressionBytes =
		start[VERSION_OFFSET] > 1 ||
		start[VERSION_OFFSET + 1] >= COMPRESSION_BYTE_VERSION
			? 1
			: integerBytes;
	const nameOffset =
		HEADER_BYTES + compressionBytes + CREATION_TIME_FIELDS * integerBytes;
	const name = readText(start, nameOffset, integerBytes);
	return name && (readText(start, name.end, integerBytes)?.text ?? null);
}

function readText(
	buffer: Buffer,
	offset: number,
	integerBytes: number
): { text: string; end: number } | null {
	const textOffset = offset + integerBytes;
	if (textOffset > buffer.length) return null;
	const length = buffer[offset] === 0 ? buffer.readUInt32LE(offset + 1) : 0;
	const end = textOffset + length;
	return end <= buffer.length
		? { text: buffer.toString('utf8', textOffset, end), end }
		: null;
}

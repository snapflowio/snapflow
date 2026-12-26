/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BSONError, type Document, deserialize } from 'bson';

const ARCHIVE_MAGIC = Buffer.from('6de29981', 'hex');
const DOCUMENT_SIZE_BYTES = 4;

export interface MongoArchive {
	serverVersion: string | null;
	databases: ReadonlySet<string>;
}

export function readMongoArchive(start: Buffer): MongoArchive | null {
	if (!start.subarray(0, ARCHIVE_MAGIC.length).equals(ARCHIVE_MAGIC)) {
		return null;
	}
	const [header, ...collections] = readDocuments(
		start.subarray(ARCHIVE_MAGIC.length)
	);
	if (!header) return null;
	return {
		serverVersion: text(header.server_version),
		databases: new Set(collections.flatMap(({ db }) => text(db) ?? [])),
	};
}

function readDocuments(buffer: Buffer): Document[] {
	const documents: Document[] = [];
	let rest = buffer;
	while (rest.length > DOCUMENT_SIZE_BYTES) {
		const size = rest.readInt32LE(0);
		if (size <= DOCUMENT_SIZE_BYTES || size > rest.length) break;
		try {
			documents.push(deserialize(rest.subarray(0, size)));
		} catch (error) {
			if (BSONError.isBSONError(error)) return [];
			throw error;
		}
		rest = rest.subarray(size);
	}
	return documents;
}

function text(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

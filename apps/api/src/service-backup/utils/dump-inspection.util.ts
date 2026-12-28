/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { constants, gunzipSync } from 'node:zlib';
import { BACKUP_FILE_METADATA } from '../../backup/constants/backup.constants';
import { BACKUP_ERRORS } from '../../backup/exceptions/backup.exception';
import { isGzip } from '../../common/utils/gzip.util';
import type { DatabaseVersion } from '../../database/types/database-engine.types';
import {
	compareDatabaseVersions,
	formatDatabaseVersion,
	parseDatabaseVersion,
} from '../../database/utils/database-version.util';
import {
	isEncryptedObject,
	plainObjectKey,
} from '../../destination/utils/destination-object-key.util';
import type { ObjectInspection } from '../../object-storage/types/object-inspection.types';
import { DUMP_HEADER_MAXIMUM_BYTES } from '../constants/service-backup.constants';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseDumpDefinition,
	DumpContent,
	InspectedDump,
} from '../types/database-dump.types';

const GZIP_EXTENSION = '.gz';

export function inspectDump(
	definition: DatabaseDumpDefinition,
	objectKey: string,
	object: ObjectInspection
): InspectedDump {
	const recordedVersion = parseDatabaseVersion(
		object.metadata[BACKUP_FILE_METADATA.VERSION] ?? ''
	);
	if (isEncryptedObject(objectKey)) {
		return {
			format: definition.nativeFormat,
			version: recordedVersion,
			compressed: plainObjectKey(objectKey).endsWith(GZIP_EXTENSION),
		};
	}
	const compressed = isGzip(object.start);
	const header = definition.readHeader(
		compressed ? decompressedContent(object) : plainContent(object)
	);
	return { ...header, version: header.version ?? recordedVersion, compressed };
}

export function assertDumpVersion(
	{ label, comparesMinorVersion }: DatabaseDumpDefinition,
	{ version }: InspectedDump,
	dataVersion: string | null
): void {
	const target = parseDatabaseVersion(dataVersion ?? '');
	if (!version || !target) return;
	const compared = (value: DatabaseVersion): DatabaseVersion =>
		comparesMinorVersion && version.minor !== null && target.minor !== null
			? value
			: { major: value.major, minor: null };
	if (compareDatabaseVersions(compared(version), compared(target)) <= 0) return;
	const source = formatDatabaseVersion(version);
	throw BACKUP_ERRORS.fileVersion(
		`This dump was made by ${label} ${source}, and this database runs version ${formatDatabaseVersion(target)}. An older version cannot reliably read it. Restore into a ${label} database of version ${source} or newer.`
	);
}

function plainContent({ start, end }: ObjectInspection): DumpContent {
	return { start: Buffer.from(start), end: Buffer.from(end) };
}

function decompressedContent({
	start,
	sizeBytes,
}: ObjectInspection): DumpContent {
	const whole = start.length === sizeBytes;
	try {
		const content = gunzipSync(start, {
			finishFlush: whole ? constants.Z_FINISH : constants.Z_SYNC_FLUSH,
			maxOutputLength: DUMP_HEADER_MAXIMUM_BYTES,
		});
		return { start: content, end: whole ? content : null };
	} catch {
		throw SERVICE_BACKUP_ERRORS.dumpTruncated();
	}
}

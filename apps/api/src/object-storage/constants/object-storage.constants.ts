/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from './object-storage-credential.constants';

export const OBJECT_CONTENT_TYPE = {
	VOLUME_BACKUP: 'application/vnd.snapflow.volume-backup',
	LOG_CHUNK: 'application/gzip',
	DATABASE_BACKUP: 'application/octet-stream',
	DATABASE_IMPORT: 'application/octet-stream',
	DROP_ARCHIVE: 'application/zip',
	VOLUME_ARCHIVE: 'application/gzip',
	SOURCE_ARCHIVE: 'application/gzip',
} as const;

export const PRESIGNED_URL_LIFETIME_SECONDS = {
	VOLUME_BACKUP: UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
	LOG_CHUNK: 15 * SECONDS_PER_MINUTE,
	MULTIPART_PART: 15 * SECONDS_PER_MINUTE,
	JOB_DOWNLOAD: SECONDS_PER_DAY,
	DATABASE_IMPORT: SECONDS_PER_HOUR,
	DROP_ARCHIVE: SECONDS_PER_HOUR,
} as const;

export const OBJECT_INSPECTION_BYTES = 64 * 1_024;

export const OBJECT_MULTIPART = {
	MAXIMUM_PARTS: 10_000,
	MINIMUM_PART_BYTES: 16 * 1_024 * 1_024,
	MAXIMUM_PART_BYTES: 128 * 1_024 * 1_024,
} as const;

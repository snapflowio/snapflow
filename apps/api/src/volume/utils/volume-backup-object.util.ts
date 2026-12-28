/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import type { VolumeBackupResult } from '../../machine/dto/contract/job-result.dto';
import {
	VOLUME_BACKUP,
	VOLUME_BACKUP_FORMAT,
} from '../constants/volume-backup.constants';
import type { Volume } from '../entities/volume.entity';
import { provisionedSizeGiB } from './volume-size.util';

export interface StoredBackupObjects {
	packBytes: number | null;
	manifestBytes: number | null;
}

export type StoredBackupSizes = ReadonlyMap<string, StoredBackupObjects>;

function blockCount(volumeSizeBytes: number): number {
	return Math.ceil(volumeSizeBytes / VOLUME_BACKUP_FORMAT.BLOCK_BYTES);
}

export function maximumPackBytes(volumeSizeBytes: number): number {
	return (
		blockCount(volumeSizeBytes) *
		(VOLUME_BACKUP_FORMAT.BLOCK_BYTES +
			VOLUME_BACKUP_FORMAT.SEALED_BLOCK_OVERHEAD_BYTES)
	);
}

export function maximumManifestBytes(volumeSizeBytes: number): number {
	return (
		VOLUME_BACKUP_FORMAT.MANIFEST_ENVELOPE_BYTES +
		blockCount(volumeSizeBytes) * VOLUME_BACKUP_FORMAT.MANIFEST_ENTRY_BYTES
	);
}

export function diskSizeGiB(volumeSizeBytes: number): number {
	return Math.ceil(volumeSizeBytes / BYTES_PER_GIB);
}

export function storedBackupProblem(
	volume: Pick<Volume, 'sizeGiB' | 'attemptedSizeGiB'>,
	result: VolumeBackupResult,
	stored: StoredBackupObjects | undefined
): string | null {
	const { artifactId, volumeSizeBytes, referencedArtifactIds } = result;
	if (diskSizeGiB(volumeSizeBytes) > provisionedSizeGiB(volume)) {
		return VOLUME_BACKUP.DISK_SIZE_REASON;
	}
	const { packBytes = null, manifestBytes = null } = stored ?? {};
	const packMissing =
		packBytes === null && referencedArtifactIds.includes(artifactId);
	if (manifestBytes === null || packMissing) {
		return VOLUME_BACKUP.NOT_STORED_REASON;
	}
	return (packBytes ?? 0) > maximumPackBytes(volumeSizeBytes) ||
		manifestBytes > maximumManifestBytes(volumeSizeBytes)
		? VOLUME_BACKUP.OVERSIZED_REASON
		: null;
}

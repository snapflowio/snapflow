/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { VolumeBackupResult } from '../../machine/dto/contract/job-result.dto';
import type { Job } from '../../machine-job/entities/job.entity';
import type { VolumeBackupReference } from '../../machine-job/types/stored-job-payload.types';
import { VOLUME_BACKUP } from '../constants/volume-backup.constants';
import type { Volume } from '../entities/volume.entity';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import {
	assertBackupMatchesRequest,
	assertBackupResult,
	backupFenceMatches,
} from './volume-backup-fence.util';

export type VolumeBackupJob = Pick<
	Job,
	'resourceId' | 'machineId' | 'status' | 'errorMessage'
>;

interface SettledBackup {
	job: VolumeBackupJob;
	request: VolumeBackupReference;
	backup: VolumeBackup;
	volume: Volume;
}

export function expectedVolumeSizeBytes(
	volume: Pick<Volume, 'sizeGiB'>
): string {
	return String(volume.sizeGiB * VOLUME_BACKUP.BYTES_PER_GIB);
}

export function settledBackup(
	job: VolumeBackupJob,
	request: VolumeBackupReference,
	backupByArtifactId: ReadonlyMap<string, VolumeBackup>,
	volumeById: ReadonlyMap<string, Volume>
): SettledBackup | null {
	const backup = backupByArtifactId.get(request.artifactId);
	if (!backup) {
		throw new Error(`Volume backup ${request.artifactId} was not found`);
	}
	if (backup.state === VolumeBackupState.COMPLETED) {
		return null;
	}
	assertBackupMatchesRequest(backup, request, job.resourceId, job.machineId);
	const volume = volumeById.get(request.volumeId);
	if (!volume) {
		throw new Error(`Volume ${request.volumeId} was not found`);
	}
	return { job, request, backup, volume };
}

function fenceMatches({ job, request, volume }: SettledBackup): boolean {
	return backupFenceMatches(volume, request, job.resourceId, job.machineId);
}

export function applyFailedBackup(settled: SettledBackup): void {
	const { job, backup, volume } = settled;
	backup.state = VolumeBackupState.ERROR;
	backup.errorReason = job.errorMessage ?? VOLUME_BACKUP.FAILED_REASON;
	if (fenceMatches(settled)) {
		volume.backupState = VolumeBackupState.ERROR;
	}
}

function assertReferencedPacks(
	result: VolumeBackupResult,
	completedById: ReadonlyMap<string, VolumeBackup>
): void {
	for (const artifactId of result.referencedArtifactIds) {
		if (artifactId === result.artifactId) continue;
		if (completedById.get(artifactId)?.volumeId !== result.volumeId) {
			throw new Error(
				`Volume backup ${result.artifactId} references unknown pack ${artifactId}`
			);
		}
	}
}

export function applyCompletedBackup(
	settled: SettledBackup,
	result: VolumeBackupResult | undefined,
	completedById: ReadonlyMap<string, VolumeBackup>,
	completedAt: Date
): void {
	const { request, backup, volume } = settled;
	if (!fenceMatches(settled)) {
		backup.state = VolumeBackupState.ERROR;
		backup.errorReason = VOLUME_BACKUP.DETACHED_REASON;
		return;
	}
	if (!result) {
		throw new Error(
			`Volume backup result ${request.artifactId} was not returned`
		);
	}
	assertBackupResult(result, request);
	assertReferencedPacks(result, completedById);
	backup.state = VolumeBackupState.COMPLETED;
	backup.packSizeBytes = result.packSizeBytes.toString();
	backup.manifestSizeBytes = result.manifestSizeBytes.toString();
	backup.changedBytes = result.changedBytes.toString();
	backup.referencedArtifactIds = result.referencedArtifactIds;
	backup.completedAt = completedAt;
	backup.errorReason = null;
	volume.generation = request.backupGeneration;
	volume.backupArtifactId = request.artifactId;
	volume.backupGeneration = request.backupGeneration;
	volume.backupState = VolumeBackupState.COMPLETED;
	volume.lastBackupAt = completedAt;
}

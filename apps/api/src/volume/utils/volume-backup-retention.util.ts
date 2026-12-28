/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { addMilliseconds } from '../../common/utils/time.util';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage-credential.constants';
import { VOLUME_BACKUP_RETENTION } from '../constants/volume-backup.constants';
import type { Volume } from '../entities/volume.entity';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';

export interface VolumeBackupRetentionPlan {
	pruneManifests: VolumeBackup[];
	retireBackups: VolumeBackup[];
	deleteBackups: VolumeBackup[];
}

export function uploadsClosedBefore(now: Date): Date {
	return addMilliseconds(
		now,
		-UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK *
			MILLISECONDS_PER_SECOND
	);
}

function uploadClosed(
	{ completedAt, updatedAt }: VolumeBackup,
	closedBefore: Date
): boolean {
	return (completedAt ?? updatedAt) <= closedBefore;
}

function discard(
	plan: VolumeBackupRetentionPlan,
	backup: VolumeBackup,
	closedBefore: Date
): void {
	if (uploadClosed(backup, closedBefore)) {
		plan.deleteBackups.push(backup);
	} else if (backup.state !== VolumeBackupState.ERROR) {
		plan.retireBackups.push(backup);
	}
}

export function planDeletedVolumeBackups(
	backups: readonly VolumeBackup[],
	closedBefore: Date
): VolumeBackupRetentionPlan {
	const plan: VolumeBackupRetentionPlan = {
		pruneManifests: [],
		retireBackups: [],
		deleteBackups: [],
	};
	for (const backup of backups) {
		if (backup.state === VolumeBackupState.PENDING) {
			plan.retireBackups.push(backup);
		} else {
			discard(plan, backup, closedBefore);
		}
	}
	return plan;
}

function retainedArtifactIds(
	volume: Pick<Volume, 'backupArtifactId'>,
	backups: readonly VolumeBackup[],
	expired: ReadonlySet<string>
): Set<string> {
	const newestCompleted = backups
		.filter(
			(backup) =>
				backup.state === VolumeBackupState.COMPLETED &&
				!backup.prunedAt &&
				!expired.has(backup.artifactId)
		)
		.sort((left, right) => right.backupGeneration - left.backupGeneration)
		.slice(0, VOLUME_BACKUP_RETENTION.RETAINED_COMPLETED_BACKUPS)
		.map((backup) => backup.artifactId);
	const inFlightBases = backups.flatMap((backup) =>
		backup.state === VolumeBackupState.PENDING && backup.baseArtifactId
			? [backup.baseArtifactId]
			: []
	);
	return new Set([
		...newestCompleted,
		...inFlightBases,
		...(volume.backupArtifactId ? [volume.backupArtifactId] : []),
	]);
}

export function planVolumeBackupRetention(
	volume: Pick<Volume, 'backupArtifactId'>,
	backups: readonly VolumeBackup[],
	expired: ReadonlySet<string>,
	closedBefore: Date
): VolumeBackupRetentionPlan {
	const retained = retainedArtifactIds(volume, backups, expired);
	const referencedPacks = new Set(
		backups
			.filter((backup) => retained.has(backup.artifactId))
			.flatMap((backup) => backup.referencedArtifactIds)
	);
	const plan: VolumeBackupRetentionPlan = {
		pruneManifests: [],
		retireBackups: [],
		deleteBackups: [],
	};
	for (const backup of backups) {
		if (
			backup.state === VolumeBackupState.PENDING ||
			retained.has(backup.artifactId)
		) {
			continue;
		}
		if (
			backup.state === VolumeBackupState.COMPLETED &&
			referencedPacks.has(backup.artifactId)
		) {
			if (!backup.prunedAt) plan.pruneManifests.push(backup);
			continue;
		}
		discard(plan, backup, closedBefore);
	}
	return plan;
}

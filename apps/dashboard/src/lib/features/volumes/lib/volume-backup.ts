/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Volume, VolumeState } from '@snapflow/api-client';

const RESTORABLE_STATES: ReadonlySet<VolumeState> = new Set([
	VolumeState.Ready,
	VolumeState.Released,
	VolumeState.RestoreFailed,
]);

export const NO_BACKUP_REASON = 'This volume has no finished backup yet';

export function canRestoreVolume({ state }: Volume): boolean {
	return RESTORABLE_STATES.has(state);
}

export function hasVolumeBackup({ backupArtifactId }: Volume): boolean {
	return backupArtifactId !== undefined;
}

export const OLD_DISK_KEPT_TITLE = 'An old disk with newer data is kept';
export const OLD_DISK_KEPT_DESCRIPTION =
	'This volume was restored from a backup. The machine it left still has its old disk, with changes made after that backup.';
export const AUTOMATIC_BACKUP_LABEL = 'Back up automatically';
export const AUTOMATIC_BACKUP_DESCRIPTION =
	'Scheduled backups run while this is on. A volume is still backed up before its machine retires.';
export const PAUSING_BACKUP_TITLE = 'Backups pause writes to this volume';
export const PAUSING_BACKUP_DESCRIPTION =
	'The disk of its machine cannot take instant copies, so writes wait while a backup reads the whole volume. This can take minutes for a large volume.';

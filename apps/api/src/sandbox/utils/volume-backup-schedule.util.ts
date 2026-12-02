/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DueVolumeBackupRow } from '../queries/volume-backup-schedule.query';

export type DueVolumeBackup = Omit<DueVolumeBackupRow, 'volumeId'> & {
	volumeIds: DueVolumeBackupRow['volumeId'][];
};

export function groupDueVolumeBackups(
	rows: readonly DueVolumeBackupRow[]
): DueVolumeBackup[] {
	const dueBySandboxId = new Map<string, DueVolumeBackup>();
	for (const { volumeId, sandboxId, organizationId, machineId } of rows) {
		const due = dueBySandboxId.get(sandboxId) ?? {
			sandboxId,
			organizationId,
			machineId,
			volumeIds: [],
		};
		due.volumeIds.push(volumeId);
		dueBySandboxId.set(sandboxId, due);
	}
	return [...dueBySandboxId.values()];
}

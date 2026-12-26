/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BackupState } from '../../../volume/enums/backup-state.enum';
import { Workload } from '../../entities/workload.entity';

const UNFINISHED_BACKUP_STATES: ReadonlySet<BackupState> = new Set([
	BackupState.PENDING,
	BackupState.IN_PROGRESS,
]);

export function abandonedBackup({
	backupState,
}: Pick<Workload, 'backupState'>): Partial<Workload> {
	return UNFINISHED_BACKUP_STATES.has(backupState)
		? Workload.getBackupStateUpdate(BackupState.NONE)
		: {};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BackupState } from '../../../volume/enums/backup-state.enum';
import { DISK_HOLDING_STATES } from '../../constants/workload-state-machine.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';

export type StoppedDiskFields = Pick<
	Workload,
	| 'state'
	| 'desiredState'
	| 'backupState'
	| 'lastBackupAt'
	| 'stateChangedAt'
	| 'terminatedAt'
	| 'recoverable'
>;

export function backupPredatesStop(
	workload: StoppedDiskFields,
	stoppedAt: Date | null
): boolean {
	const { lastBackupAt, terminatedAt } = workload;
	if (
		!DISK_HOLDING_STATES.has(workload.state) ||
		workload.backupState !== BackupState.COMPLETED ||
		workload.recoverable ||
		lastBackupAt === null ||
		stoppedAt === null ||
		stoppedAt.getTime() === terminatedAt?.getTime()
	) {
		return false;
	}
	return (
		lastBackupAt < stoppedAt ||
		(workload.desiredState !== WorkloadDesiredState.STARTED &&
			lastBackupAt < workload.stateChangedAt)
	);
}

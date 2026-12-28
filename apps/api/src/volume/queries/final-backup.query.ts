/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { REMOVED_VOLUME_STATES } from '../constants/volume.constants';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';

export const KEPT_VOLUME_SQL = `(volume."homeMachineId" IS NOT NULL
	AND volume.state NOT IN (${sqlValueList(REMOVED_VOLUME_STATES)}))`;

export const FINAL_BACKUP_MISSING_SQL = `(${KEPT_VOLUME_SQL}
	AND volume.state <> '${VolumeState.RESTORE_FAILED}'
	AND EXISTS (
		SELECT 1 FROM organization_funding funding
		WHERE funding."organizationId" = volume."organizationId"
		  AND funding."computeStoppedAt" IS NOT NULL
		  AND NOT EXISTS (
			SELECT 1 FROM volume_backup backup
			WHERE backup."volumeId" = volume.id
			  AND backup.state = '${VolumeBackupState.COMPLETED}'
			  AND backup."createdAt" >= funding."computeStoppedAt"
		  )
	))`;

export const FINAL_BACKUP_POSSIBLE_SQL = `(${FINAL_BACKUP_MISSING_SQL}
	AND machine.state = '${MachineState.READY}'
	AND volume.state = '${VolumeState.READY}')`;

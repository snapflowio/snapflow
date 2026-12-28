/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DATA_OPERATION_KINDS } from '../constants/backup.constants';

export interface RunningDataOperation {
	kind: DeploymentKind;
	serviceBackupId: string | null;
}

const RUNNING_OPERATIONS_SQL = `SELECT d.kind, d."serviceBackupId"
	FROM deployment d
	LEFT JOIN service_backup backup ON backup.id = d."serviceBackupId"
	LEFT JOIN volume_archive archive ON archive.id = d."volumeArchiveId"
	WHERE d.status = ?
	  AND d.kind = any(array[?]::varchar[])
	  AND coalesce(d."serviceId", backup."serviceId", archive."serviceId") = ?`;

export function runningDataOperations(
	manager: EntityManager,
	serviceId: string
): Promise<RunningDataOperation[]> {
	return manager.execute<RunningDataOperation[]>(RUNNING_OPERATIONS_SQL, [
		DeploymentStatus.RUNNING,
		[...DATA_OPERATION_KINDS],
		serviceId,
	]);
}

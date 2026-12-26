/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { SERVICE_OWNER_KINDS } from '../../workload/constants/workload.constants';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { VolumeState } from '../enums/volume-state.enum';
import {
	FINAL_BACKUP_MISSING_SQL,
	KEPT_VOLUME_SQL,
} from './final-backup.query';

export interface UnfundedVolumeRow {
	id: string;
	awaitsFinalBackup: boolean;
}

export function releasableVolumes(
	manager: EntityManager,
	organizationId: string
): Promise<UnfundedVolumeRow[]> {
	return manager.execute<UnfundedVolumeRow[]>(
		`SELECT volume.id, coalesce(${FINAL_BACKUP_MISSING_SQL}, false) AS "awaitsFinalBackup"
		FROM volume LEFT JOIN machine ON machine.id = volume."homeMachineId"
		WHERE volume."organizationId" = ?
		  AND (${KEPT_VOLUME_SQL}
			OR (volume.state = ? AND volume."backupArtifactId" IS NULL))
		ORDER BY volume.id`,
		[organizationId, VolumeState.RELEASED]
	);
}

export async function keepsRentedDisks(
	manager: EntityManager,
	organizationId: string
): Promise<boolean> {
	const [{ kept }] = await manager.execute<[{ kept: boolean }]>(
		`SELECT EXISTS (
			SELECT 1 FROM volume JOIN machine ON machine.id = volume."homeMachineId"
			WHERE volume."organizationId" = ? AND ${KEPT_VOLUME_SQL}
		) OR EXISTS (
			SELECT 1 FROM workload
			WHERE workload."organizationId" = ? AND workload."machineId" IS NOT NULL
			  AND (workload."ownerKind" IN (${sqlValueList(SERVICE_OWNER_KINDS)})
				OR (workload."ownerKind" = ? AND workload.state = ?))
			  AND workload."desiredState" <> ?
		) AS kept`,
		[
			organizationId,
			organizationId,
			WorkloadOwnerKind.SANDBOX,
			WorkloadState.ERROR,
			WorkloadDesiredState.DESTROYED,
		]
	);
	return kept;
}

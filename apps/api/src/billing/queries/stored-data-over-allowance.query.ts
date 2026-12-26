/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { REMOVED_VOLUME_STATES } from '../../volume/constants/volume.constants';
import { VolumeBackupState } from '../../volume/enums/volume-backup-state.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { STORAGE_FREE_BYTES } from '../constants/billing.constants';
import {
	STORED_PART_SQL,
	STORED_PARTS,
	STORED_SNAPSHOT_SQL,
	StoredItemKind,
} from './stored-parts.query';

const BACKUP_PARTS_SQL = `SELECT ${STORED_PART_SQL.volumeBackup('pack.id')}
	FROM unnest(backup."referencedArtifactIds" || backup."artifactId") AS pack(id)`;

const STORED_ITEMS_SQL = `SELECT '${StoredItemKind.SNAPSHOT}' AS kind, snapshot.id::text AS id,
		NULL::uuid AS "volumeId", snapshot."createdAt" AS "storedAt",
		ARRAY[${STORED_PART_SQL.snapshot}] AS parts
	FROM snapshot
	WHERE snapshot."organizationId" = ? AND ${STORED_SNAPSHOT_SQL.sql}
	UNION ALL
	SELECT '${StoredItemKind.ROLLBACK}', rollback.id::text, NULL, rollback."createdAt",
		ARRAY(SELECT ${STORED_PART_SQL.rollbackImage}
			FROM jsonb_each_text(rollback.images) AS image(container, ref))
	FROM rollback
	WHERE rollback."organizationId" = ? AND rollback."removedAt" IS NULL
	UNION ALL
	SELECT '${StoredItemKind.VOLUME_BACKUP}', backup."artifactId"::text, backup."volumeId",
		backup."createdAt", ARRAY(${BACKUP_PARTS_SQL})
	FROM volume_backup backup
	JOIN volume ON volume.id = backup."volumeId"
	WHERE backup."organizationId" = ? AND backup.state = ? AND backup."prunedAt" IS NULL
	  AND volume.state <> ALL(ARRAY[?]::volume_state_enum[])
	UNION ALL
	SELECT '${StoredItemKind.ARCHIVE}', workload.id, NULL,
		coalesce(workload."lastBackupAt", workload."createdAt"),
		ARRAY[${STORED_PART_SQL.archive}] || ARRAY(
			SELECT volume_part.part
			FROM jsonb_array_elements(workload.volumes) AS mount
			JOIN volume ON volume.id = (mount->>'volumeId')::uuid
			JOIN volume_backup backup ON backup."artifactId" = volume."backupArtifactId"
			CROSS JOIN LATERAL (${BACKUP_PARTS_SQL}) AS volume_part(part)
		)
	FROM workload
	WHERE workload."organizationId" = ? AND workload.state = ? AND workload."desiredState" <> ?`;

const STORED_DATA_OVER_ALLOWANCE_SQL = `WITH stored AS (
		SELECT all_stored.part, all_stored.bytes
		FROM (${STORED_PARTS.sql}) all_stored
		WHERE all_stored."organizationId" = ?
	), item AS (${STORED_ITEMS_SQL}),
	newest_use AS (
		SELECT DISTINCT ON (stored.part) item.kind, item.id, stored.bytes
		FROM stored JOIN item ON stored.part = ANY(item.parts)
		ORDER BY stored.part, item."storedAt" DESC, item.kind, item.id
	), sized AS (
		SELECT item.kind, item.id, item."volumeId", item."storedAt", sum(newest_use.bytes) AS bytes
		FROM item JOIN newest_use USING (kind, id)
		GROUP BY item.kind, item.id, item."volumeId", item."storedAt"
		HAVING sum(newest_use.bytes) > 0
	), kept AS (
		SELECT sized.*,
			sum(sized.bytes) OVER (ORDER BY sized."storedAt" DESC, sized.kind, sized.id) AS total
		FROM sized
	)
	SELECT kept.kind, kept.id, kept."volumeId" FROM kept
	WHERE kept.total > ?
	ORDER BY kept."storedAt", kept.kind, kept.id`;

export type StoredItem =
	| {
			kind: typeof StoredItemKind.VOLUME_BACKUP;
			id: string;
			volumeId: string;
	  }
	| {
			kind: Exclude<StoredItemKind, typeof StoredItemKind.VOLUME_BACKUP>;
			id: string;
			volumeId: null;
	  };

export function storedDataOverAllowance(
	manager: EntityManager,
	organizationId: string
): Promise<StoredItem[]> {
	return manager.execute<StoredItem[]>(STORED_DATA_OVER_ALLOWANCE_SQL, [
		...STORED_PARTS.bindings,
		organizationId,
		organizationId,
		...STORED_SNAPSHOT_SQL.bindings,
		organizationId,
		organizationId,
		VolumeBackupState.COMPLETED,
		REMOVED_VOLUME_STATES,
		organizationId,
		WorkloadState.ARCHIVED,
		WorkloadDesiredState.DESTROYED,
		STORAGE_FREE_BYTES.toString(),
	]);
}

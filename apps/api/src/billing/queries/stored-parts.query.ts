/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_GIBIBYTE } from '../../marketplace/constants/pricing.constants';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { VolumeBackupState } from '../../volume/enums/volume-backup-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

export const StoredItemKind = {
	SNAPSHOT: 'snapshot',
	ROLLBACK: 'rollback',
	VOLUME_BACKUP: 'volume_backup',
	ARCHIVE: 'archive',
} as const;

export type StoredItemKind =
	(typeof StoredItemKind)[keyof typeof StoredItemKind];

export const STORED_PART_SQL = {
	snapshot: `'${StoredItemKind.SNAPSHOT}:' || coalesce(snapshot.ref, snapshot.id::text)`,
	rollbackImage: `'${StoredItemKind.ROLLBACK}:' || split_part(image.ref, '@', 2)`,
	volumeBackup: (artifactId: string) =>
		`'${StoredItemKind.VOLUME_BACKUP}:' || ${artifactId}`,
	archive: `'${StoredItemKind.ARCHIVE}:' || workload.id`,
} as const;

export const STORED_SNAPSHOT_SQL = {
	sql: `snapshot."organizationId" IS NOT NULL AND snapshot.general = false
		  AND snapshot.size IS NOT NULL AND snapshot.state <> ?`,
	bindings: [SnapshotState.REMOVING],
} as const;

export const STORED_PARTS = {
	sql: `SELECT image."organizationId", image.part, image.bytes FROM (
			SELECT DISTINCT ON (snapshot."organizationId", coalesce(snapshot.ref, snapshot.id::text))
				snapshot."organizationId", ${STORED_PART_SQL.snapshot} AS part,
				ceil(snapshot.size * ?::numeric)::bigint AS bytes
			FROM snapshot
			WHERE ${STORED_SNAPSHOT_SQL.sql}
			ORDER BY snapshot."organizationId", coalesce(snapshot.ref, snapshot.id::text), snapshot.size DESC
		) image
		UNION ALL
		SELECT rollback."organizationId",
			'${StoredItemKind.ROLLBACK}:' || split_part(image.ref, '@', 2),
			ceil(max((rollback."imageSizesGiB"->>image.ref)::numeric) * ?::numeric)::bigint
		FROM rollback
		CROSS JOIN LATERAL jsonb_each_text(rollback.images) AS image(container, ref)
		WHERE rollback."removedAt" IS NULL
		GROUP BY rollback."organizationId", split_part(image.ref, '@', 2)
		HAVING NOT bool_or(EXISTS (
			SELECT 1 FROM service
			JOIN workload ON workload."ownerKind" = ? AND workload."ownerId" = service.id::text
			WHERE service.id = rollback."serviceId"
			  AND workload.state <> ?
			  AND (
				service."deployedVersionId" = rollback."versionId"
				OR jsonb_exists(workload."runtimeRegistries", image.ref)
			  )
		))
		UNION ALL
		SELECT backup."organizationId", ${STORED_PART_SQL.volumeBackup('backup."artifactId"')},
			coalesce(backup."packSizeBytes", 0) + coalesce(backup."manifestSizeBytes", 0)
		FROM volume_backup backup
		WHERE backup.state = ?
		UNION ALL
		SELECT workload."organizationId", ${STORED_PART_SQL.archive}, workload."backupSizeBytes"
		FROM workload
		WHERE workload.state = ? AND workload."backupSizeBytes" IS NOT NULL`,
	bindings: [
		BYTES_PER_GIBIBYTE.toString(),
		...STORED_SNAPSHOT_SQL.bindings,
		BYTES_PER_GIBIBYTE.toString(),
		WorkloadOwnerKind.SERVICE,
		WorkloadState.DESTROYED,
		VolumeBackupState.COMPLETED,
		WorkloadState.ARCHIVED,
	],
} as const;

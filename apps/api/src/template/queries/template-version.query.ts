/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { TemplateVersion } from '../entities/template-version.entity';

export const DEPLOYABLE_TEMPLATE_VERSIONS_CTE = `deployable AS (
	SELECT DISTINCT ON (version."templateId")
		version."templateId", version."versionKey", snapshot.id AS "snapshotId"
	FROM "template_version" version
	JOIN "snapshot" snapshot
		ON snapshot.general AND snapshot.name = version."snapshotName" AND snapshot.state = ?
	WHERE version."verifiedAt" IS NOT NULL
	ORDER BY version."templateId", version."createdAt" DESC, version."versionKey" DESC
)`;

const DEPLOYABLE_VERSIONS_SQL = `WITH ${DEPLOYABLE_TEMPLATE_VERSIONS_CTE}
	SELECT "templateId", "versionKey", "snapshotId" FROM deployable`;

const RETIRABLE_SNAPSHOTS_SQL = `WITH ${DEPLOYABLE_TEMPLATE_VERSIONS_CTE},
	current_version AS (
		SELECT * FROM jsonb_to_recordset(?::jsonb) AS current_version("templateId" varchar, "versionKey" varchar)
	),
	referenced AS (
		SELECT "templateId", "versionKey" FROM "template_deployment"
		UNION
		SELECT "templateId", "previousVersionKey" FROM "template_deployment"
		WHERE "previousVersionKey" IS NOT NULL
	)
	SELECT snapshot.id
	FROM "template_version" version
	JOIN "snapshot" snapshot ON snapshot.general AND snapshot.name = version."snapshotName"
	WHERE NOT EXISTS (
			SELECT 1 FROM deployable
			WHERE deployable."templateId" = version."templateId" AND deployable."versionKey" = version."versionKey"
		)
		AND NOT EXISTS (
			SELECT 1 FROM current_version
			WHERE current_version."templateId" = version."templateId" AND current_version."versionKey" = version."versionKey"
		)
		AND NOT EXISTS (
			SELECT 1 FROM referenced
			WHERE referenced."templateId" = version."templateId" AND referenced."versionKey" = version."versionKey"
		)`;

const VERSION_SNAPSHOT_STATES_SQL = `SELECT version."templateId", version."versionKey", snapshot.state AS "snapshotState"
	FROM "template_version" version
	LEFT JOIN "snapshot" snapshot ON snapshot.general AND snapshot.name = version."snapshotName"`;

export type TemplateVersionKey = Readonly<{
	templateId: string;
	versionKey: string;
}>;

export type DeployableTemplateVersion = TemplateVersionKey &
	Readonly<{ snapshotId: string }>;

export type TemplateVersionSnapshotState = TemplateVersionKey &
	Readonly<{ snapshotState: SnapshotState | null }>;

export type TemplateVersionInsert = Pick<
	TemplateVersion,
	'templateId' | 'versionKey' | 'manifest' | 'imageReference' | 'snapshotName'
>;

export async function insertMissingTemplateVersions(
	manager: EntityManager,
	rows: readonly TemplateVersionInsert[]
): Promise<void> {
	if (rows.length === 0) return;
	await manager
		.createQueryBuilder(TemplateVersion)
		.insert([...rows])
		.onConflict(['templateId', 'versionKey'])
		.ignore()
		.execute();
}

export function findDeployableTemplateVersions(
	manager: EntityManager
): Promise<DeployableTemplateVersion[]> {
	return manager.execute<DeployableTemplateVersion[]>(DEPLOYABLE_VERSIONS_SQL, [
		SnapshotState.ACTIVE,
	]);
}

export async function findRetirableTemplateSnapshotIds(
	manager: EntityManager,
	current: readonly TemplateVersionKey[]
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		RETIRABLE_SNAPSHOTS_SQL,
		[SnapshotState.ACTIVE, JSON.stringify(current)]
	);
	return rows.map(({ id }) => id);
}

export function findTemplateVersionSnapshotStates(
	manager: EntityManager
): Promise<TemplateVersionSnapshotState[]> {
	return manager.execute<TemplateVersionSnapshotState[]>(
		VERSION_SNAPSHOT_STATES_SQL
	);
}

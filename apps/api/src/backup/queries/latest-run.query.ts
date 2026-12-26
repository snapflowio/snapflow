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
import type { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import type { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DEPLOYMENT_OWNER_COLUMN } from '../../deployment/constants/deployment.constants';

export interface BackupRuns {
	ownerKind: DeploymentOwnerKind;
	kind: DeploymentKind;
}

export interface LatestRun {
	id: string;
	status: DeploymentStatus;
	errorMessage: string | null;
	createdAt: Date;
}

type LatestRunRow = Omit<LatestRun, 'createdAt'> & {
	backupId: string;
	createdAt: string;
};

export async function latestRuns(
	manager: EntityManager,
	{ ownerKind, kind }: BackupRuns,
	backupIds: readonly string[]
): Promise<Map<string, LatestRun>> {
	const column = `run."${DEPLOYMENT_OWNER_COLUMN[ownerKind]}"`;
	const rows = await manager.execute<LatestRunRow[]>(
		`SELECT DISTINCT ON (${column}) ${column} AS "backupId",
				run.id, run.status, run."errorMessage", run."createdAt"
		 FROM deployment run
		 WHERE ${column} = ANY(ARRAY[?]::uuid[]) AND run.kind = ?
		 ORDER BY ${column}, run."createdAt" DESC, run.id DESC`,
		[[...backupIds], kind]
	);
	return new Map(
		rows.map(({ backupId, createdAt, ...run }) => [
			backupId,
			{ ...run, createdAt: new Date(createdAt) },
		])
	);
}

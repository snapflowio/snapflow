/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { firstProjectLocation } from '../../organization/queries/project-location.query';
import type { ScopedProjectLocation } from '../../organization/utils/project-scope.util';

export const DEPLOYMENT_SERVICE_ID_SQL =
	'coalesce(d."serviceId", preview."serviceId", schedule."serviceId", backup."serviceId", archive."serviceId")';

export const DEPLOYMENT_OWNERS_JOIN_SQL = `LEFT JOIN schedule ON schedule.id = d."scheduleId"
	LEFT JOIN service_backup backup ON backup.id = d."serviceBackupId"
	LEFT JOIN volume_archive archive ON archive.id = d."volumeArchiveId"
	LEFT JOIN preview_deployment preview ON preview.id = d."previewDeploymentId"`;

const DEPLOYMENT_LOCATION_SQL = `SELECT d."organizationId", e."projectId", s."environmentId", s.id AS "serviceId"
	FROM deployment d
	${DEPLOYMENT_OWNERS_JOIN_SQL}
	LEFT JOIN service s ON s.id = ${DEPLOYMENT_SERVICE_ID_SQL}
	LEFT JOIN environment e ON e.id = s."environmentId"
	WHERE d.id = ?`;

const ROLLBACK_LOCATION_SQL = `SELECT r."organizationId", e."projectId", s."environmentId", r."serviceId"
	FROM rollback r
	JOIN service s ON s.id = r."serviceId"
	JOIN environment e ON e.id = s."environmentId"
	WHERE r.id = ? AND r."removedAt" IS NULL`;

export function deploymentLocation(
	manager: EntityManager,
	deploymentId: string
): Promise<ScopedProjectLocation | null> {
	return firstProjectLocation(manager, DEPLOYMENT_LOCATION_SQL, deploymentId);
}

export function rollbackLocation(
	manager: EntityManager,
	rollbackId: string
): Promise<ScopedProjectLocation | null> {
	return firstProjectLocation(manager, ROLLBACK_LOCATION_SQL, rollbackId);
}

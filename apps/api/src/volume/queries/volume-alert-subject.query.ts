/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

interface VolumeAlertSubject {
	projectName: string;
	environmentName: string | null;
}

const VOLUME_ALERT_SUBJECT_SQL = `
	SELECT coalesce(project.name, organization.name) AS "projectName",
		environment.name AS "environmentName"
	FROM volume
	JOIN organization ON organization.id = volume."organizationId"
	LEFT JOIN project ON project.id = volume."projectId"
	LEFT JOIN environment ON environment.id = volume."environmentId"
	WHERE volume.id = ?`;

export async function volumeAlertSubject(
	manager: EntityManager,
	volumeId: string
): Promise<VolumeAlertSubject | null> {
	const [subject] = await manager.execute<VolumeAlertSubject[]>(
		VOLUME_ALERT_SUBJECT_SQL,
		[volumeId]
	);
	return subject ?? null;
}

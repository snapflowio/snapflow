/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';

export interface NotificationServiceSubject {
	serviceId: string;
	serviceName: string;
	serviceKind: ServiceKind;
	environmentId: string;
	environmentName: string;
	projectId: string;
	projectName: string;
}

const SERVICE_SUBJECT_SQL = `
	SELECT service.id AS "serviceId",
		service.name AS "serviceName",
		service.kind AS "serviceKind",
		environment.id AS "environmentId",
		environment.name AS "environmentName",
		project.id AS "projectId",
		project.name AS "projectName"
	FROM service
	JOIN environment ON environment.id = service."environmentId"
	JOIN project ON project.id = environment."projectId"
	WHERE service.id = ?`;

export async function notificationServiceSubject(
	manager: EntityManager,
	serviceId: string
): Promise<NotificationServiceSubject | null> {
	const [subject] = await manager.execute<NotificationServiceSubject[]>(
		SERVICE_SUBJECT_SQL,
		[serviceId]
	);
	return subject ?? null;
}

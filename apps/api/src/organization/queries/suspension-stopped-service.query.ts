/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SUSPENSION_KINDS_RESTORING_SERVICES } from '../constants/organization-suspension.constants';
import type { SuspensionStoppedService } from '../entities/suspension-stopped-service.entity';

export type StoppedService = Pick<
	SuspensionStoppedService,
	'id' | 'organizationId' | 'serviceId' | 'stoppedAt' | 'restoreAttempts'
>;

export async function recordStoppedServices(
	manager: EntityManager,
	serviceIds: readonly string[]
): Promise<void> {
	if (serviceIds.length === 0) return;
	await manager.execute(
		`INSERT INTO suspension_stopped_service ("organizationId", "serviceId", "stoppedAt")
		 SELECT service."organizationId", service.id, clock_timestamp()
		 FROM service
		 WHERE service.id = ANY(ARRAY[?]::uuid[])
		   AND EXISTS (
		     SELECT 1
		     FROM organization_suspension held
		     WHERE held."organizationId" = service."organizationId"
		       AND held.kind IN (?))
		 ORDER BY service.id
		 ON CONFLICT ("serviceId") DO UPDATE
		 SET "stoppedAt" = excluded."stoppedAt", "restoreAttempts" = 0`,
		[[...serviceIds], [...SUSPENSION_KINDS_RESTORING_SERVICES]]
	);
}

export function restorableStoppedServices(
	manager: EntityManager,
	after: string | null,
	limit: number
): Promise<StoppedService[]> {
	return manager.execute<StoppedService[]>(
		`SELECT stopped.id, stopped."organizationId", stopped."serviceId",
		        stopped."stoppedAt", stopped."restoreAttempts"
		 FROM suspension_stopped_service stopped
		 JOIN organization ON organization.id = stopped."organizationId"
		 WHERE organization."deletedAt" IS NULL
		   AND NOT (organization.suspended
		     AND (organization."suspendedUntil" IS NULL
		       OR organization."suspendedUntil" > CURRENT_TIMESTAMP))
		   AND (?::uuid IS NULL OR stopped.id > ?::uuid)
		 ORDER BY stopped.id
		 LIMIT ?`,
		[after, after, limit]
	);
}

export async function forgetStoppedServicesOfDeletedOrganizations(
	manager: EntityManager
): Promise<void> {
	await manager.execute(
		`DELETE FROM suspension_stopped_service stopped
		 USING organization
		 WHERE organization.id = stopped."organizationId"
		   AND organization."deletedAt" IS NOT NULL`
	);
}

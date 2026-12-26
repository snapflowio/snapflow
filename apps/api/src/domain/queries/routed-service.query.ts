/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { EXPOSURE_DESIRED_STATE } from '../../networking/enums/exposure-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadRuntimeState } from '../../workload/enums/workload-runtime-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const ROUTED_SERVICES_SQL = `SELECT s.id, s."organizationId"
	FROM service s
	WHERE s.id > ?
	  AND (EXISTS (SELECT 1 FROM domain d WHERE d."serviceId" = s.id)
	    OR EXISTS (SELECT 1 FROM service_port p WHERE p."serviceId" = s.id)
	    OR EXISTS (SELECT 1 FROM exposure e
	               WHERE e."serviceId" = s.id
	                 AND e."desiredState" = ?
	                 AND (e."domainId" IS NOT NULL OR e."publicPortReservationId" IS NOT NULL)))`;

const CHANGED_SQL = `
	  AND (EXISTS (SELECT 1 FROM workload w
	               WHERE w."ownerKind" = ? AND w."ownerId" = s.id::text AND w."updatedAt" >= ?)
	    OR EXISTS (SELECT 1 FROM deployment d
	               WHERE d."serviceId" = s.id AND (d."updatedAt" >= ? OR d."finishedAt" >= ?))
	    OR EXISTS (SELECT 1 FROM domain d WHERE d."serviceId" = s.id AND d."updatedAt" >= ?)
	    OR EXISTS (SELECT 1 FROM service_port p WHERE p."serviceId" = s.id AND p."updatedAt" >= ?)
	    OR EXISTS (SELECT 1 FROM exposure e
	               JOIN workload w ON w.id = e."workloadId"
	               LEFT JOIN workload_observed_status status ON status."workloadId" = w.id
	               WHERE e."serviceId" = s.id
	                 AND e."desiredState" = ?
	                 AND e."publicPortReservationId" IS NOT NULL
	                 AND (w.state <> ?
	                   OR status.state IS DISTINCT FROM ?
	                   OR status."workloadReadyAt" IS NULL)))`;

const PAGE_SQL = `
	ORDER BY s.id ASC
	LIMIT ?`;

const BEFORE_EVERY_SERVICE = '00000000-0000-0000-0000-000000000000';

export interface RoutedService {
	id: string;
	organizationId: string;
}

export interface RoutedServicePage {
	afterId: string | null;
	changedSince: Date | null;
	limit: number;
}

export function routedServices(
	manager: EntityManager,
	{ afterId, changedSince, limit }: RoutedServicePage
): Promise<RoutedService[]> {
	const routed = [
		afterId ?? BEFORE_EVERY_SERVICE,
		EXPOSURE_DESIRED_STATE.ACTIVE,
	];
	if (!changedSince) {
		return manager.execute<RoutedService[]>(
			`${ROUTED_SERVICES_SQL}${PAGE_SQL}`,
			[...routed, limit]
		);
	}
	return manager.execute<RoutedService[]>(
		`${ROUTED_SERVICES_SQL}${CHANGED_SQL}${PAGE_SQL}`,
		[
			...routed,
			WorkloadOwnerKind.SERVICE,
			changedSince,
			changedSince,
			changedSince,
			changedSince,
			changedSince,
			EXPOSURE_DESIRED_STATE.ACTIVE,
			WorkloadState.STARTED,
			WorkloadRuntimeState.STARTED,
			limit,
		]
	);
}

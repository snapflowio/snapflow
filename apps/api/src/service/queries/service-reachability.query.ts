/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import type { Domain } from '../../domain/entities/domain.entity';

export interface ReachabilityTarget
	extends Pick<Domain, 'host' | 'path' | 'https' | 'certificateType'> {
	serviceId: string;
	runtimeState: ServiceRuntimeState;
}

const DUE_REACHABILITY_TARGETS_SQL = `SELECT target.*
	FROM (
		SELECT DISTINCT ON (s.id)
			s.id AS "serviceId",
			s."runtimeState",
			d.host,
			d.path,
			d.https,
			d."certificateType",
			r."checkedAt"
		FROM service s
		JOIN domain d ON d."serviceId" = s.id
			AND d.enabled
			AND d."verificationState" = ?
		LEFT JOIN service_reachability r ON r."serviceId" = s.id
		WHERE s."runtimeState" IN (?, ?, ?)
			AND (r."checkedAt" IS NULL
				OR r."checkedAt" < now() - make_interval(secs => ?))
		ORDER BY s.id, d."createdAt", d.id
	) target
	ORDER BY target."checkedAt" ASC NULLS FIRST
	LIMIT ?`;

export function dueReachabilityTargets(
	manager: EntityManager,
	{ recheckSeconds, limit }: { recheckSeconds: number; limit: number }
): Promise<ReachabilityTarget[]> {
	return manager.execute<ReachabilityTarget[]>(DUE_REACHABILITY_TARGETS_SQL, [
		DomainVerificationState.ACTIVE,
		ServiceRuntimeState.RUNNING,
		ServiceRuntimeState.UNREACHABLE,
		ServiceRuntimeState.DEGRADED,
		recheckSeconds,
		limit,
	]);
}

const UNTARGETED_SQL = `NOT EXISTS (
		SELECT 1 FROM domain d
		WHERE d."serviceId" = r."serviceId"
			AND d.enabled
			AND d."verificationState" = ?
	)`;

export async function untargetedReachabilityServiceIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ serviceId: string }[]>(
		`SELECT r."serviceId" FROM service_reachability r WHERE ${UNTARGETED_SQL}`,
		[DomainVerificationState.ACTIVE]
	);
	return rows.map(({ serviceId }) => serviceId);
}

export async function deleteUntargetedReachability(
	manager: EntityManager,
	serviceId: string
): Promise<void> {
	await manager.execute(
		`DELETE FROM service_reachability r
			WHERE r."serviceId" = ? AND ${UNTARGETED_SQL}`,
		[serviceId, DomainVerificationState.ACTIVE]
	);
}

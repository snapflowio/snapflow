/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { EXPOSURE_KIND } from '../enums/exposure-kind.enum';
import { NETWORK_PROTOCOL } from '../enums/network-protocol.enum';

const WORKLOADS_MISSING_SYSTEM_EXPOSURES_SQL = `SELECT workload.id
	FROM "workload"
	WHERE workload."desiredState" <> ?
		AND ((
			SELECT COUNT(DISTINCT exposure."systemService")
			FROM "exposure" exposure
			WHERE exposure."workloadId" = workload.id
				AND exposure.kind = ?
		) < (CAST(? AS jsonb) ->> workload."ownerKind"::text)::integer OR EXISTS (
			SELECT 1
			FROM "exposure" exposure
			WHERE exposure."workloadId" = workload.id
				AND exposure.kind = ?
				AND exposure."desiredState" <> ?
				AND ((
					exposure.protocol = ?
					AND (
						exposure.policy -> 'allowedOrigins' <> CAST(? AS jsonb)
						OR exposure.policy ->> 'allowCredentials' <> 'true'
						OR exposure.policy ->> 'forceHttps' <> ?
					)
				) OR (
					exposure.protocol = ?
					AND exposure.policy ->> 'connectionsPerSource' IS DISTINCT FROM ?
				))
		))
	ORDER BY workload."createdAt" ASC
	LIMIT ?`;

export async function workloadIdsMissingSystemExposures(
	manager: EntityManager,
	expected: {
		serviceCounts: Readonly<Record<string, number>>;
		dashboardOrigin: string;
		forceHttps: boolean;
		tcpConnectionsPerSource: number;
		limit: number;
	}
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		WORKLOADS_MISSING_SYSTEM_EXPOSURES_SQL,
		[
			WorkloadDesiredState.DESTROYED,
			EXPOSURE_KIND.SYSTEM,
			JSON.stringify(expected.serviceCounts),
			EXPOSURE_KIND.SYSTEM,
			EXPOSURE_DESIRED_STATE.DELETED,
			NETWORK_PROTOCOL.HTTP,
			JSON.stringify([expected.dashboardOrigin]),
			String(expected.forceHttps),
			NETWORK_PROTOCOL.TCP,
			String(expected.tcpConnectionsPerSource),
			expected.limit,
		]
	);
	return rows.map(({ id }) => id);
}

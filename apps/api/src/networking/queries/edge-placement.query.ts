/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { EDGE_CONTROL_LIMITS } from '../constants/edge.constants';
import { ACTIVE_BACKEND_STATES } from '../constants/exposure.constants';
import { LIVE_BINDING_STATES } from '../constants/machine-tunnel.constants';
import { EDGE_STATUS } from '../enums/edge-status.enum';
import {
	NETWORK_PROTOCOL,
	type NetworkProtocol,
} from '../enums/network-protocol.enum';

const LIVE_ROUTE_SQL = `backend.state = ANY(ARRAY[?]::varchar[])
    AND backend."leaseExpiresAt" > ?`;

const SELECT_EDGE_SQL = `SELECT edge.id
FROM network_edge edge
LEFT JOIN LATERAL (
  SELECT binding."observedRttMilliseconds"
  FROM machine_edge_binding binding
  WHERE binding."machineId" = ?
    AND binding."edgeId" = edge.id
    AND binding."observedState" = ANY(ARRAY[?]::varchar[])
    AND binding."leaseExpiresAt" > ?
  ORDER BY binding."updatedAt" DESC, binding.id DESC
  LIMIT 1
) binding ON true
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS total
  FROM sandbox_exposure_backend backend
  WHERE backend."edgeId" = edge.id
    AND ${LIVE_ROUTE_SQL}
) routes ON true
WHERE edge.status = ?
  AND edge."sessionExpiresAt" > ?
  AND edge."lastHeartbeatAt" > ?
  AND edge."reachabilityConfirmedAt" > ?
  AND ? = ANY(edge."supportedProtocols")
  AND edge."observedCapacity" IS NOT NULL
  AND (edge."observedCapacity"->>'placementEligible')::boolean
  AND (edge."observedCapacity"->>'tunnelHeadroom')::integer > 0
  AND CASE ?
    WHEN ? THEN (edge."observedCapacity"->>'httpRequestHeadroom')::integer > 0
      AND (edge."observedCapacity"->>'httpConnectionHeadroom')::integer > 0
      AND (edge."observedCapacity"->>'httpStreamHeadroom')::integer > 0
    WHEN ? THEN (edge."observedCapacity"->>'tcpConnectionHeadroom')::integer > 0
    WHEN ? THEN (edge."observedCapacity"->>'udpFlowHeadroom')::integer > 0
    ELSE false
  END
  AND routes.total < ?
  AND NOT (edge.id = ANY(ARRAY[?]::uuid[]))
ORDER BY (edge.id = ?) DESC,
  binding."observedRttMilliseconds" ASC NULLS LAST,
  routes.total ASC,
  (edge."observedCapacity"->>'cpuUtilization')::numeric ASC NULLS LAST,
  edge.id ASC
LIMIT 1`;

export async function selectEdgeId(
	manager: EntityManager,
	criteria: {
		machineId: string;
		protocol: NetworkProtocol;
		observedAt: Date;
		heartbeatAfter: Date;
		reachableAfter: Date;
		preferredEdgeId: string | null;
		excludedEdgeIds: string[];
	}
): Promise<string | null> {
	const [selected] = await manager.execute<{ id: string }[]>(SELECT_EDGE_SQL, [
		criteria.machineId,
		LIVE_BINDING_STATES,
		criteria.observedAt,
		ACTIVE_BACKEND_STATES,
		criteria.observedAt,
		EDGE_STATUS.ACTIVE,
		criteria.observedAt,
		criteria.heartbeatAfter,
		criteria.reachableAfter,
		criteria.protocol,
		criteria.protocol,
		NETWORK_PROTOCOL.HTTP,
		NETWORK_PROTOCOL.TCP,
		NETWORK_PROTOCOL.UDP,
		EDGE_CONTROL_LIMITS.maximumRoutesPerSnapshot,
		criteria.excludedEdgeIds,
		criteria.preferredEdgeId,
	]);
	return selected?.id ?? null;
}

const COUNT_OTHER_EDGE_ROUTES_SQL = `SELECT COUNT(*)::integer AS total
FROM sandbox_exposure_backend backend
WHERE backend."edgeId" = ?
  AND backend."exposureId" <> ?
  AND ${LIVE_ROUTE_SQL}`;

export async function countOtherLiveEdgeRoutes(
	manager: EntityManager,
	edgeId: string,
	exposureId: string,
	observedAt: Date
): Promise<number> {
	const [row] = await manager.execute<{ total: number }[]>(
		COUNT_OTHER_EDGE_ROUTES_SQL,
		[edgeId, exposureId, ACTIVE_BACKEND_STATES, observedAt]
	);
	return row?.total ?? 0;
}

const REPORTED_EDGE_VERSIONS_SQL = `SELECT id, "lastReportedVersion" AS version
FROM network_edge
WHERE status = ? AND "lastReportedVersion" IS NOT NULL`;

export function findReportedEdgeVersions(
	manager: EntityManager
): Promise<{ id: string; version: string }[]> {
	return manager.execute(REPORTED_EDGE_VERSIONS_SQL, [EDGE_STATUS.ACTIVE]);
}

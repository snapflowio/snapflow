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

const EDGE_ROUTES_SQL = `SELECT
    COUNT(*) FILTER (WHERE backend."exposureId" <> ?) AS others,
    COALESCE(bool_or(
      backend."exposureId" = ? AND backend."leaseExpiresAt" > ?
    ), false) AS "servesExposure"
  FROM exposure_backend backend
  WHERE backend.state = ANY(ARRAY[?]::varchar[])
    AND (backend."leaseExpiresAt" > ? OR backend."machineId" = ?)`;

export interface EdgeRouteClaim {
	exposureId: string;
	machineId: string;
	observedAt: Date;
}

const edgeRoutesParameters = ({
	exposureId,
	machineId,
	observedAt,
}: EdgeRouteClaim) => [
	exposureId,
	exposureId,
	observedAt,
	ACTIVE_BACKEND_STATES,
	observedAt,
	machineId,
];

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
CROSS JOIN LATERAL (
  ${EDGE_ROUTES_SQL}
    AND backend."edgeId" = edge.id
) routes
CROSS JOIN LATERAL (
  SELECT COALESCE(
    (edge."observedCapacity"->>'placementEligible')::boolean
    AND (edge."observedCapacity"->>'tunnelHeadroom')::integer > 0
    AND CASE ?
      WHEN ? THEN (edge."observedCapacity"->>'httpRequestHeadroom')::integer > 0
        AND (edge."observedCapacity"->>'httpConnectionHeadroom')::integer > 0
        AND (edge."observedCapacity"->>'httpStreamHeadroom')::integer > 0
      WHEN ? THEN (edge."observedCapacity"->>'tcpConnectionHeadroom')::integer > 0
      WHEN ? THEN (edge."observedCapacity"->>'udpFlowHeadroom')::integer > 0
      ELSE false
    END
    AND routes.others < ?,
    false
  ) AS available
) room
WHERE edge.status = ?
  AND edge."sessionExpiresAt" > ?
  AND edge."lastHeartbeatAt" > ?
  AND edge."reachabilityConfirmedAt" > ?
  AND ? = ANY(edge."supportedProtocols")
  AND (room.available OR routes."servesExposure")
  AND NOT (edge.id = ANY(ARRAY[?]::uuid[]))
ORDER BY room.available DESC,
  array_position(ARRAY[?]::uuid[], edge.id) ASC NULLS LAST,
  binding."observedRttMilliseconds" ASC NULLS LAST,
  routes.others ASC,
  (edge."observedCapacity"->>'cpuUtilization')::numeric ASC NULLS LAST,
  edge.id ASC
LIMIT 1`;

export async function selectEdgeId(
	manager: EntityManager,
	criteria: EdgeRouteClaim & {
		protocol: NetworkProtocol;
		heartbeatAfter: Date;
		reachableAfter: Date;
		preferredEdgeIds: string[];
		excludedEdgeIds: string[];
	}
): Promise<string | null> {
	const [selected] = await manager.execute<{ id: string }[]>(SELECT_EDGE_SQL, [
		criteria.machineId,
		LIVE_BINDING_STATES,
		criteria.observedAt,
		...edgeRoutesParameters(criteria),
		criteria.protocol,
		NETWORK_PROTOCOL.HTTP,
		NETWORK_PROTOCOL.TCP,
		NETWORK_PROTOCOL.UDP,
		EDGE_CONTROL_LIMITS.maximumRoutesPerSnapshot,
		EDGE_STATUS.ACTIVE,
		criteria.observedAt,
		criteria.heartbeatAfter,
		criteria.reachableAfter,
		criteria.protocol,
		criteria.excludedEdgeIds,
		criteria.preferredEdgeIds,
	]);
	return selected?.id ?? null;
}

const EDGE_ROUTE_ROOM_SQL = `SELECT routes.others < ? OR routes."servesExposure" AS available
FROM (
  ${EDGE_ROUTES_SQL}
    AND backend."edgeId" = ?
) routes`;

export async function hasEdgeRouteRoom(
	manager: EntityManager,
	edgeId: string,
	claim: EdgeRouteClaim
): Promise<boolean> {
	const [room] = await manager.execute<{ available: boolean }[]>(
		EDGE_ROUTE_ROOM_SQL,
		[
			EDGE_CONTROL_LIMITS.maximumRoutesPerSnapshot,
			...edgeRoutesParameters(claim),
			edgeId,
		]
	);
	return room?.available ?? false;
}

const REPORTED_EDGE_VERSIONS_SQL = `SELECT id, "lastReportedVersion" AS version
FROM network_edge
WHERE status = ? AND "lastReportedVersion" IS NOT NULL`;

export function findReportedEdgeVersions(
	manager: EntityManager
): Promise<{ id: string; version: string }[]> {
	return manager.execute(REPORTED_EDGE_VERSIONS_SQL, [EDGE_STATUS.ACTIVE]);
}

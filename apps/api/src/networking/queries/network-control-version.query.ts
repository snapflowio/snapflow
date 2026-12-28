/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Machine } from '../../machine/entities/machine.entity';
import type { Edge } from '../entities/edge.entity';

type EdgeRouteTableVersionRow = Pick<Edge, 'id' | 'routeTableVersion'>;
type MachineTunnelPlanVersionRow = Pick<Machine, 'id' | 'tunnelPlanVersion'>;

const ADVANCE_EDGE_ROUTE_TABLES_SQL = `UPDATE "network_edge"
SET "routeTableVersion" = "routeTableVersion" + 1,
  "routeTableGeneratedAt" = ?
WHERE id = ANY(ARRAY[?]::uuid[])
RETURNING id, "routeTableVersion"::text AS "routeTableVersion"`;

const ADVANCE_MACHINE_TUNNEL_PLANS_SQL = `UPDATE "machine"
SET "tunnelPlanVersion" = "tunnelPlanVersion" + 1,
  "tunnelPlanGeneratedAt" = ?
WHERE id = ANY(ARRAY[?]::uuid[])
RETURNING id, "tunnelPlanVersion"::text AS "tunnelPlanVersion"`;

export function advanceEdgeRouteTables(
	manager: EntityManager,
	edgeIds: readonly string[],
	generatedAt: Date
): Promise<EdgeRouteTableVersionRow[]> {
	return manager.execute<EdgeRouteTableVersionRow[]>(
		ADVANCE_EDGE_ROUTE_TABLES_SQL,
		[generatedAt, edgeIds]
	);
}

export function advanceMachineTunnelPlans(
	manager: EntityManager,
	machineIds: readonly string[],
	generatedAt: Date
): Promise<MachineTunnelPlanVersionRow[]> {
	return manager.execute<MachineTunnelPlanVersionRow[]>(
		ADVANCE_MACHINE_TUNNEL_PLANS_SQL,
		[generatedAt, machineIds]
	);
}

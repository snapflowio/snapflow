/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const STALE_EGRESS_RATES_SQL = `SELECT workload.id AS "workloadId", target."bandwidthBps"
	FROM jsonb_to_recordset(?::jsonb) AS target("organizationId" uuid, "bandwidthBps" double precision)
	JOIN workload ON workload."organizationId" = target."organizationId"
	WHERE workload.state <> ?
		AND workload."egressTierBandwidthBps" IS DISTINCT FROM target."bandwidthBps"`;

export interface OrganizationEgressRate {
	readonly organizationId: string;
	readonly bandwidthBps: number | null;
}

export interface StaleWorkloadEgressRate {
	readonly workloadId: string;
	readonly bandwidthBps: number | null;
}

export function staleWorkloadEgressRates(
	manager: EntityManager,
	rates: readonly OrganizationEgressRate[]
): Promise<StaleWorkloadEgressRate[]> {
	if (rates.length === 0) return Promise.resolve([]);
	return manager.execute<StaleWorkloadEgressRate[]>(STALE_EGRESS_RATES_SQL, [
		JSON.stringify(rates),
		WorkloadState.DESTROYED,
	]);
}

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
import type { UnmetDemandDto } from '../dto/unmet-demand.dto';
import { CAPACITY_CPU_SQL } from './machine-eligibility.query';

const UNMET_DEMAND_SUMMARY_SQL = `SELECT demand."priceClass", demand.continent,
		count(*)::int AS requests,
		sum(demand.cpu)::float8 AS vcpus,
		sum(demand.gpu)::int AS gpus
	FROM unmet_demand demand
	WHERE demand."createdAt" > now() - (? * interval '1 day')
	GROUP BY demand."priceClass", demand.continent
	ORDER BY requests DESC, demand."priceClass", demand.continent
	LIMIT ?`;

const UNMET_MACHINE_DEMAND_SQL = `SELECT count(DISTINCT demand."organizationId")::int AS requests
	FROM unmet_demand demand
	JOIN machine ON machine.id = ?
	WHERE demand."createdAt" > now() - (? * interval '1 day')
	  AND demand."priceClass" = ANY(ARRAY[?]::varchar[])
	  AND (demand.continent IS NULL OR demand.continent = ?)
	  AND demand.cpu <= ${CAPACITY_CPU_SQL}
	  AND demand.gpu <= machine."gpuCount"`;

export function unmetDemandSummary(
	manager: EntityManager,
	days: number,
	limit: number
): Promise<UnmetDemandDto[]> {
	return manager.execute<UnmetDemandDto[]>(UNMET_DEMAND_SUMMARY_SQL, [
		days,
		limit,
	]);
}

export async function unmetMachineDemandOrganizations(
	manager: EntityManager,
	machine: Pick<Machine, 'id' | 'continent'>,
	priceClasses: readonly string[],
	days: number
): Promise<number> {
	const [row] = await manager.execute<{ requests: number }[]>(
		UNMET_MACHINE_DEMAND_SQL,
		[machine.id, days, priceClasses, machine.continent]
	);
	return row?.requests ?? 0;
}

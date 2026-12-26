/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { DatedLogSource } from '../types/log-source.types';

const SERVICE_LOG_SOURCES_SQL = `
	SELECT workload.id, newest."lastAt"
	FROM workload
	CROSS JOIN LATERAL (
		SELECT chunk."lastAt"
		FROM log_chunk chunk
		WHERE chunk."sourceKind" = ? AND chunk."sourceId" = workload.id
		ORDER BY chunk."seqTo" DESC
		LIMIT 1
	) newest
	WHERE workload."ownerKind" = ?
	  AND workload."ownerId" = ?
	  AND (?::uuid IS NULL OR workload."deploymentId" = ?::uuid)
	  AND (?::timestamptz IS NULL OR newest."lastAt" >= ?::timestamptz)
	ORDER BY newest."lastAt" DESC, workload.id
	LIMIT ?`;

export interface ServiceLogSourceFilter {
	serviceId: string;
	deploymentId?: string;
	since: Date | null;
	limit: number;
}

export async function serviceLogSources(
	manager: EntityManager,
	{ serviceId, deploymentId, since, limit }: ServiceLogSourceFilter
): Promise<DatedLogSource[]> {
	const version = deploymentId ?? null;
	const rows = await manager.execute<{ id: string; lastAt: unknown }[]>(
		SERVICE_LOG_SOURCES_SQL,
		[
			LogSourceKind.WORKLOAD,
			WorkloadOwnerKind.SERVICE,
			serviceId,
			version,
			version,
			since,
			since,
			limit,
		]
	);
	return rows.map(({ id, lastAt }) => ({
		kind: LogSourceKind.WORKLOAD,
		id,
		lastAt: parseDatabaseTimestamp(lastAt),
	}));
}

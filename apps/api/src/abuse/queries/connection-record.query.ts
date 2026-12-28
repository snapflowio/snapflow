/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { chunks } from '../../common/utils/array-chunks.util';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import {
	CONNECTION_RECORDS,
	type ConnectionWorkloadKind,
} from '../constants/isp-complaint.constants';
import type { MachineConnectionFlowDto } from '../dto/machine-connection-report.dto';
import type { IspComplaintProtocol } from '../enums/isp-complaint-protocol.enum';

const ROWS_PER_STATEMENT = 500;
const ATTRIBUTION_SAMPLE = 2;

const ROW_PLACEHOLDER = `(?, ?, ?, ?, ?, ?, ?, date_trunc('hour', ?::timestamptz), ?, ?)`;

const UPSERT_TAIL = `
	ON CONFLICT ("workloadId", "destinationAddress", "destinationPort", protocol, "bucketStart")
	DO UPDATE SET
		"firstSeenAt" = LEAST(workload_connection_record."firstSeenAt", EXCLUDED."firstSeenAt"),
		"lastSeenAt" = GREATEST(workload_connection_record."lastSeenAt", EXCLUDED."lastSeenAt")`;

const ATTRIBUTION_SQL = `
	SELECT DISTINCT "workloadId", "workloadKind", "organizationId"
	FROM workload_connection_record
	WHERE "machineId" = ? AND "destinationAddress" = ? AND protocol = ?
	  AND (?::integer IS NULL OR "destinationPort" = ?::integer)
	  AND "firstSeenAt" <= ? AND "lastSeenAt" >= ?
	LIMIT ${ATTRIBUTION_SAMPLE}`;

const PLACED_IN_WINDOW_SQL = `
	SELECT DISTINCT workload.id, workload."organizationId"
	FROM workload
	JOIN workload_placement placement ON placement."workloadId" = workload.id
	WHERE placement."machineId" = ?
	  AND placement."placedAt" <= ?
	  AND (
		placement."releasedAt" IS NULL
		OR placement."releasedAt" + make_interval(secs => ?) >= ?
	  )`;

const PLACED_WORKLOADS_SQL = `${PLACED_IN_WINDOW_SQL}
	  AND workload.id = ANY(ARRAY[?]::varchar[])`;

const BUILDING_ORGANIZATIONS_SQL = `
	SELECT DISTINCT build."organizationId"
	FROM (${PLACED_IN_WINDOW_SQL}
	  AND workload."ownerKind" = ?
	  AND workload."organizationId" = ANY(ARRAY[?]::uuid[])) build`;

export type ConnectionRow = MachineConnectionFlowDto & {
	workloadId: string;
	workloadKind: ConnectionWorkloadKind;
	organizationId: string;
	machineId: string;
};

type ReportWindow = { windowStart: Date; windowEnd: Date };

export async function upsertConnectionRecords(
	manager: EntityManager,
	rows: readonly ConnectionRow[]
): Promise<void> {
	for (const batch of chunks(rows, ROWS_PER_STATEMENT)) {
		const values = batch.flatMap((row) => [
			row.workloadId,
			row.workloadKind,
			row.organizationId,
			row.machineId,
			row.destinationAddress,
			row.destinationPort,
			row.protocol,
			row.firstSeenAt,
			row.firstSeenAt,
			row.lastSeenAt,
		]);
		await manager.execute(
			`INSERT INTO workload_connection_record
				("workloadId", "workloadKind", "organizationId", "machineId", "destinationAddress", "destinationPort", protocol, "bucketStart", "firstSeenAt", "lastSeenAt")
			VALUES ${batch.map(() => ROW_PLACEHOLDER).join(', ')}${UPSERT_TAIL}`,
			values
		);
	}
}

function placedInWindow(machineId: string, window: ReportWindow) {
	return [
		machineId,
		window.windowEnd,
		CONNECTION_RECORDS.releaseGraceSeconds,
		window.windowStart,
	];
}

export async function workloadsPlacedOnMachine(
	manager: EntityManager,
	machineId: string,
	workloadIds: readonly string[],
	window: ReportWindow
) {
	if (workloadIds.length === 0) return [];
	return manager.execute<{ id: string; organizationId: string }[]>(
		PLACED_WORKLOADS_SQL,
		[...placedInWindow(machineId, window), [...new Set(workloadIds)]]
	);
}

export async function organizationsBuildingOnMachine(
	manager: EntityManager,
	machineId: string,
	organizationIds: readonly string[],
	window: ReportWindow
): Promise<Set<string>> {
	if (organizationIds.length === 0) return new Set();
	const rows = await manager.execute<{ organizationId: string }[]>(
		BUILDING_ORGANIZATIONS_SQL,
		[
			...placedInWindow(machineId, window),
			WorkloadOwnerKind.BUILD,
			[...new Set(organizationIds)],
		]
	);
	return new Set(rows.map((row) => row.organizationId));
}

export async function attributedWorkloads(
	manager: EntityManager,
	query: {
		machineId: string;
		destinationAddress: string;
		destinationPort: number | null;
		protocol: IspComplaintProtocol;
		from: Date;
		until: Date;
	}
) {
	return manager.execute<
		{
			workloadId: string;
			workloadKind: ConnectionWorkloadKind;
			organizationId: string;
		}[]
	>(ATTRIBUTION_SQL, [
		query.machineId,
		query.destinationAddress,
		query.protocol,
		query.destinationPort,
		query.destinationPort,
		query.until,
		query.from,
	]);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { TRAFFIC_OBSERVATION_SETTLE_SECONDS } from '../constants/machine-report.constants';

const CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL = `UPDATE machine_listing SET "trafficCapReachedAt" = NULL
	WHERE "trafficCapReachedAt" < date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`;

const LOCK_MACHINE_TRAFFIC_SQL = `SELECT "trafficMonth", "trafficBytes", "trafficCapReachedAt", "monthlyTrafficCapGb",
		"trafficObservedThrough", "trafficEdgeObservedBytes", "trafficReceiptObservedBytes"
	FROM machine_listing
	WHERE "machineId" = ?
	FOR UPDATE`;

const UPDATE_MACHINE_TRAFFIC_SQL = `UPDATE machine_listing
	SET "trafficMonth" = ?, "trafficBytes" = ?, "trafficCapReachedAt" = ?,
		"trafficObservedThrough" = ?, "trafficEdgeObservedBytes" = ?, "trafficReceiptObservedBytes" = ?
	WHERE "machineId" = ?`;

const PLATFORM_OBSERVED_TRAFFIC_SQL = `WITH bounds AS (
		SELECT (?::text || '-01 00:00:00+00')::timestamptz AS started_at,
			(?::text || '-01 00:00:00+00')::timestamptz + interval '1 month' AS ended_at
	),
	slice AS (
		SELECT COALESCE(?::timestamptz, '-infinity'::timestamptz) AS after,
			GREATEST(?::timestamptz, now() - make_interval(secs => ?)) AS through
	),
	edge AS (
		SELECT COALESCE(SUM((sample->>'bytesIn')::numeric + (sample->>'bytesOut')::numeric), 0) AS bytes
		FROM bounds
		CROSS JOIN slice
		JOIN edge_usage_checkpoint checkpoint
			ON checkpoint."acceptedAt" > slice.after
			AND checkpoint."acceptedAt" <= slice.through
			AND checkpoint."intervalEndedAt" > bounds.started_at
			AND checkpoint."intervalEndedAt" <= bounds.ended_at
		CROSS JOIN LATERAL jsonb_array_elements(checkpoint.payload->'samples') sample
		JOIN sandbox_exposure_backend backend
			ON backend.id = (sample->>'backendId')::uuid
			AND backend."edgeId" = checkpoint."edgeId"
			AND backend."assignmentGeneration" = (sample->>'assignmentGeneration')::integer
		WHERE backend."machineId" = ?
	),
	billed AS (
		SELECT COALESCE(SUM(receipt."acceptedInternetEgressDeltaBytes" + receipt."acceptedInternetIngressDeltaBytes"), 0) AS bytes
		FROM bounds
		CROSS JOIN slice
		JOIN machine_usage_receipt receipt
			ON receipt."machineId" = ?
			AND receipt."receivedAt" > slice.after
			AND receipt."receivedAt" <= slice.through
			AND receipt."sampledAt" > bounds.started_at
			AND receipt."sampledAt" <= bounds.ended_at
	)
	SELECT edge.bytes::text AS "edgeBytes", billed.bytes::text AS "receiptBytes", slice.through AS "observedThrough"
	FROM edge CROSS JOIN billed CROSS JOIN slice`;

type DatabaseTimestamp = string;

export type MachineTrafficState = Pick<
	MachineListing,
	'trafficMonth' | 'trafficBytes' | 'monthlyTrafficCapGb'
> & {
	trafficCapReachedAt: DatabaseTimestamp | null;
	trafficObservedThrough: DatabaseTimestamp | null;
	trafficEdgeObservedBytes: string | null;
	trafficReceiptObservedBytes: string | null;
};

export interface MachineTrafficUpdate {
	trafficMonth: string;
	trafficBytes: bigint;
	trafficCapReachedAt: DatabaseTimestamp | Date | null;
	trafficObservedThrough: DatabaseTimestamp;
	trafficEdgeObservedBytes: bigint;
	trafficReceiptObservedBytes: bigint;
}

export interface PlatformObservedTraffic {
	edgeBytes: bigint;
	receiptBytes: bigint;
	observedThrough: DatabaseTimestamp;
}

interface PlatformObservedTrafficRow {
	edgeBytes: string;
	receiptBytes: string;
	observedThrough: DatabaseTimestamp;
}

export async function clearPreviousMonthTrafficCaps(
	manager: EntityManager
): Promise<void> {
	await manager.execute(CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL);
}

export async function lockMachineTraffic(
	manager: EntityManager,
	machineId: string
): Promise<MachineTrafficState | undefined> {
	const [row] = await manager.execute<MachineTrafficState[]>(
		LOCK_MACHINE_TRAFFIC_SQL,
		[machineId]
	);
	return row;
}

export async function updateMachineTraffic(
	manager: EntityManager,
	machineId: string,
	update: MachineTrafficUpdate
): Promise<void> {
	await manager.execute(UPDATE_MACHINE_TRAFFIC_SQL, [
		update.trafficMonth,
		update.trafficBytes.toString(),
		update.trafficCapReachedAt,
		update.trafficObservedThrough,
		update.trafficEdgeObservedBytes.toString(),
		update.trafficReceiptObservedBytes.toString(),
		machineId,
	]);
}

export async function platformObservedTraffic(
	manager: EntityManager,
	machineId: string,
	month: string,
	observedAfter: DatabaseTimestamp | null
): Promise<PlatformObservedTraffic> {
	const [row] = await manager.execute<PlatformObservedTrafficRow[]>(
		PLATFORM_OBSERVED_TRAFFIC_SQL,
		[
			month,
			month,
			observedAfter,
			observedAfter,
			TRAFFIC_OBSERVATION_SETTLE_SECONDS,
			machineId,
			machineId,
		]
	);
	return {
		edgeBytes: BigInt(row.edgeBytes),
		receiptBytes: BigInt(row.receiptBytes),
		observedThrough: row.observedThrough,
	};
}

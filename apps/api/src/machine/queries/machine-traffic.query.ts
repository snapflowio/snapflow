/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL = `UPDATE machine_listing SET "trafficCapReachedAt" = NULL
	WHERE "trafficCapReachedAt" < date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`;

const TRAFFIC_MONTH_BOUNDS_SQL = `bounds AS (
		SELECT (?::text || '-01 00:00:00+00')::timestamptz AS started_at,
			(?::text || '-01 00:00:00+00')::timestamptz + interval '1 month' AS ended_at
	)`;

const PLATFORM_OBSERVED_TRAFFIC_SQL = `WITH ${TRAFFIC_MONTH_BOUNDS_SQL},
	edge AS (
		SELECT COALESCE(SUM((sample->>'bytesIn')::numeric + (sample->>'bytesOut')::numeric), 0) AS bytes
		FROM bounds
		JOIN edge_usage_checkpoint checkpoint
			ON checkpoint."intervalEndedAt" > bounds.started_at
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
		JOIN machine_usage_receipt receipt
			ON receipt."sampledAt" > bounds.started_at
			AND receipt."sampledAt" <= bounds.ended_at
		WHERE receipt."machineId" = ?
	)
	SELECT edge.bytes::text AS edge_bytes, billed.bytes::text AS billed_bytes
	FROM edge CROSS JOIN billed`;

interface PlatformObservedTrafficRow {
	edge_bytes: string;
	billed_bytes: string;
}

export async function clearPreviousMonthTrafficCaps(
	manager: EntityManager
): Promise<void> {
	await manager.execute(CLEAR_PREVIOUS_MONTH_TRAFFIC_CAPS_SQL);
}

export async function platformObservedTrafficBytes(
	manager: EntityManager,
	machineId: string,
	month: string
): Promise<bigint[]> {
	const [row] = await manager.execute<PlatformObservedTrafficRow[]>(
		PLATFORM_OBSERVED_TRAFFIC_SQL,
		[month, month, machineId, machineId]
	);
	return row ? [BigInt(row.edge_bytes), BigInt(row.billed_bytes)] : [];
}

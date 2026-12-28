/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import {
	MACHINE_THRESHOLD,
	MachineThresholdMetric,
} from '../constants/machine-threshold.constants';

const READINGS_SQL = `
	SELECT machine.id AS "machineId",
		machine."organizationId",
		machine.name AS "machineName",
		reading.metric,
		reading.value,
		CASE WHEN threshold."machineId" IS NULL THEN ${MACHINE_THRESHOLD_PERCENT.DEFAULT} ELSE threshold."limitPercent" END AS "limitPercent",
		threshold."exceededSince",
		threshold."notifiedAt"
	FROM machine
	CROSS JOIN LATERAL (VALUES
		('${MachineThresholdMetric.CPU}', machine."currentCpuUsagePercentage"::float8),
		('${MachineThresholdMetric.MEMORY}', machine."currentMemoryUsagePercentage"::float8),
		('${MachineThresholdMetric.DISK}', machine."currentDiskUsagePercentage"::float8)
	) AS reading(metric, value)
	LEFT JOIN machine_threshold threshold
	  ON threshold."machineId" = machine.id AND threshold.metric = reading.metric
	WHERE machine."lastChecked" >= transaction_timestamp() - make_interval(secs => ?)
	  AND machine."withdrawnAt" IS NULL
	  AND EXISTS (
		SELECT 1
		FROM notification_channel channel
		WHERE channel."organizationId" = machine."organizationId"
		  AND channel.enabled
		  AND channel."serverThreshold"
	  )`;

const CLEAR_RECOVERED_SQL = `
	WITH readings AS (${READINGS_SQL})
	UPDATE machine_threshold threshold
	SET "exceededSince" = NULL, "notifiedAt" = NULL
	FROM readings
	WHERE threshold."machineId" = readings."machineId"
	  AND threshold.metric = readings.metric
	  AND threshold."exceededSince" IS NOT NULL
	  AND (
		readings."limitPercent" IS NULL
		OR readings.value < readings."limitPercent"
			- CASE WHEN threshold."notifiedAt" IS NULL THEN 0 ELSE ${MACHINE_THRESHOLD.RECOVERY_MARGIN_PERCENT} END
	  )`;

const MARK_EXCEEDED_SQL = `
	WITH readings AS (${READINGS_SQL})
	INSERT INTO machine_threshold ("machineId", metric, "limitPercent", "exceededSince")
	SELECT "machineId", metric, "limitPercent", transaction_timestamp()
	FROM readings
	WHERE "exceededSince" IS NULL AND value >= "limitPercent"
	ORDER BY "machineId", metric
	ON CONFLICT ("machineId", metric)
	DO UPDATE SET "exceededSince" = COALESCE(machine_threshold."exceededSince", excluded."exceededSince")`;

const CLAIM_ALERTS_SQL = `
	WITH readings AS (${READINGS_SQL})
	UPDATE machine_threshold threshold
	SET "notifiedAt" = transaction_timestamp()
	FROM readings
	WHERE threshold."machineId" = readings."machineId"
	  AND threshold.metric = readings.metric
	  AND threshold."notifiedAt" IS NULL
	  AND threshold."exceededSince" <= transaction_timestamp() - make_interval(secs => ?)
	  AND readings.value >= readings."limitPercent"
	RETURNING readings."machineId", readings."organizationId", readings."machineName",
		threshold.metric, readings.value, readings."limitPercent",
		extract(epoch FROM threshold."exceededSince")::bigint::text AS "exceededSince"`;

export interface MachineThresholdAlert {
	machineId: string;
	organizationId: string;
	machineName: string;
	metric: MachineThresholdMetric;
	value: number;
	limitPercent: number;
	exceededSince: string;
}

export async function claimMachineThresholdAlerts(
	manager: EntityManager,
	freshnessSeconds: number
): Promise<MachineThresholdAlert[]> {
	await manager.execute(CLEAR_RECOVERED_SQL, [freshnessSeconds]);
	await manager.execute(MARK_EXCEEDED_SQL, [freshnessSeconds]);
	return manager.execute<MachineThresholdAlert[]>(CLAIM_ALERTS_SQL, [
		freshnessSeconds,
		MACHINE_THRESHOLD.SUSTAINED_SECONDS,
	]);
}

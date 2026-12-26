/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { SHARED_VCPUS_PER_GUARANTEED_VCPU } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import type { Machine } from '../../machine/entities/machine.entity';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { UsageMode } from '../../usage/constants/usage-lifecycle.constants';
import { CapacityUnit } from '../enums/capacity-unit.enum';
import { CAPACITY_CPU_SQL } from './machine-eligibility.query';

export const UTILIZATION_WINDOW_DAYS = {
	lastWeek: 7,
	lastMonth: 30,
} as const;

type UtilizationWindow = keyof typeof UTILIZATION_WINDOW_DAYS;

export interface RentedCapacity {
	basisPoints: number;
	unitHours: number;
}

type WindowUtilization = Record<UtilizationWindow, RentedCapacity | null>;

export type MachineUtilization = WindowUtilization & { unit: CapacityUnit };

const WINDOWS = Object.entries(UTILIZATION_WINDOW_DAYS) as [
	UtilizationWindow,
	number,
][];

const LONGEST_WINDOW_DAYS = Math.max(...Object.values(UTILIZATION_WINDOW_DAYS));

function occupiedVcpusSql(vcpus: string): string {
	return `(CASE price."cpuClass" WHEN '${CpuClass.SHARED}' THEN ${vcpus}::numeric / ${SHARED_VCPUS_PER_GUARANTEED_VCPU} ELSE ${vcpus} END)`;
}

const MACHINE_UTILIZATION_SQL = `WITH rented AS (
		SELECT usage."machineId" AS machine_id, ${occupiedVcpusSql('usage.cpu')} AS cpu, usage.gpu,
			usage."startAt" AS started, usage."endAt" AS ended
		FROM workload_billable_usage usage
		JOIN placement_price price ON price.id = usage."placementPriceId"
		WHERE usage."machineId" = ANY(ARRAY[?]::uuid[])
		  AND usage."runningMillis" > 0
		  AND usage."endAt" > now() - (? * interval '1 day')
		UNION ALL
		SELECT period."machineId", ${occupiedVcpusSql('period.cpu')}, period.gpu, period."startAt", now()
		FROM workload_usage_periods period
		JOIN placement_price price ON price.id = period."placementPriceId"
		WHERE period."machineId" = ANY(ARRAY[?]::uuid[])
		  AND period."endAt" IS NULL AND period.mode = ?
	),
	windows AS (
		SELECT machine.id, machine."gpuCount" AS gpus, ${CAPACITY_CPU_SQL} AS vcpus,
			window_days.days,
			GREATEST(machine."listedSince", now() - (window_days.days * interval '1 day')) AS since
		FROM machine
		CROSS JOIN unnest(ARRAY[?]::int[]) AS window_days(days)
		WHERE machine.id = ANY(ARRAY[?]::uuid[]) AND machine."listedSince" IS NOT NULL
	)
	SELECT windows.id AS "machineId", windows.days,
		COALESCE(sum(
			(CASE WHEN windows.gpus > 0 THEN rented.gpu ELSE rented.cpu END)
			* GREATEST(extract(epoch FROM LEAST(rented.ended, now()) - GREATEST(rented.started, windows.since)), 0)
		), 0)::float8 AS "rentedSeconds",
		((CASE WHEN windows.gpus > 0 THEN windows.gpus ELSE windows.vcpus END)
			* extract(epoch FROM now() - windows.since))::float8 AS "capacitySeconds"
	FROM windows
	LEFT JOIN rented ON rented.machine_id = windows.id
	GROUP BY windows.id, windows.days, windows.gpus, windows.vcpus, windows.since`;

interface UtilizationRow {
	machineId: string;
	days: number;
	rentedSeconds: number;
	capacitySeconds: number | null;
}

function rentedCapacity(row: UtilizationRow): RentedCapacity | null {
	if (!row.capacitySeconds) return null;
	return {
		basisPoints: Math.min(
			Math.floor(
				(BASIS_POINTS_SCALE * row.rentedSeconds) / row.capacitySeconds
			),
			BASIS_POINTS_SCALE
		),
		unitHours: row.rentedSeconds / SECONDS_PER_HOUR,
	};
}

const NO_RENTED_CAPACITY: WindowUtilization = {
	lastWeek: null,
	lastMonth: null,
};

export async function machineUtilization(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, WindowUtilization>> {
	const utilization = new Map<string, WindowUtilization>();
	if (machineIds.length === 0) return utilization;
	const rows = await manager.execute<UtilizationRow[]>(
		MACHINE_UTILIZATION_SQL,
		[
			machineIds,
			LONGEST_WINDOW_DAYS,
			machineIds,
			UsageMode.FULL,
			WINDOWS.map(([, days]) => days),
			machineIds,
		]
	);
	for (const row of rows) {
		const window = WINDOWS.find(([, days]) => days === row.days)?.[0];
		if (!window) continue;
		utilization.set(row.machineId, {
			...(utilization.get(row.machineId) ?? NO_RENTED_CAPACITY),
			[window]: rentedCapacity(row),
		});
	}
	return utilization;
}

export function utilizationOf(
	utilization: ReadonlyMap<string, WindowUtilization>,
	machine: Pick<Machine, 'id' | 'gpuCount'>
): MachineUtilization {
	return {
		...(utilization.get(machine.id) ?? NO_RENTED_CAPACITY),
		unit: machine.gpuCount > 0 ? CapacityUnit.GPU : CapacityUnit.VCPU,
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MACHINE_ASSESSMENT_REASON } from '../../billing/constants/machine-trust.constants';
import { EFFECTIVE_BILLING_LINE_AMOUNT_SQL } from '../../billing/utils/line-item/billing-line-query.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import type { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { computeIdleSql } from '../../marketplace/queries/machine-eligibility.query';
import { RENTER_LISTING_SQL } from '../../marketplace/utils/listings/listing-offer.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { MachineBenchmark } from '../entities/machine-benchmark.entity';
import { MachineSpotCheck } from '../entities/machine-spot-check.entity';
import { BenchmarkState } from '../enums/benchmark-state.enum';
import { BenchmarkTrigger } from '../enums/benchmark-trigger.enum';
import { SpotCheckState } from '../enums/spot-check-state.enum';

const EPOCH = new Date(0);

type MeasuredHardware = Pick<
	Machine,
	'inventoryDigest' | 'benchmarkedInventoryDigest' | 'fingerprintConflict'
>;

export function hardwareMeasured(machine: MeasuredHardware): boolean {
	return (
		!machine.fingerprintConflict &&
		machine.inventoryDigest !== null &&
		machine.inventoryDigest === machine.benchmarkedInventoryDigest
	);
}

export async function machineComputeIdle(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const idle = computeIdleSql();
	const rows = await manager.execute(
		`SELECT 1 FROM machine WHERE machine.id = ? AND ${idle.sql}`,
		[machineId, ...idle.bindings]
	);
	return rows.length > 0;
}

export async function benchmarkHold(
	manager: EntityManager,
	machine: MeasuredHardware & Pick<Machine, 'id'>,
	now: Date
): Promise<string | null> {
	const verified = await manager.count(MachineBenchmark, {
		machineId: machine.id,
		state: BenchmarkState.PASSED,
		validUntil: { $gt: now },
	});
	if (verified === 0 || machine.fingerprintConflict) {
		return MACHINE_ASSESSMENT_REASON.VERIFIED_BENCHMARK_REQUIRED;
	}
	return hardwareMeasured(machine)
		? null
		: MACHINE_ASSESSMENT_REASON.HARDWARE_CHANGED;
}

export async function lastVerifiedPassAt(
	manager: EntityManager,
	machineId: string,
	before: Date
): Promise<Date> {
	const [benchmark, spotCheck] = await Promise.all([
		manager.findOne(
			MachineBenchmark,
			{
				machineId,
				state: BenchmarkState.PASSED,
				completedAt: { $lt: before },
			},
			{ orderBy: { completedAt: 'DESC' } }
		),
		manager.findOne(
			MachineSpotCheck,
			{
				machineId,
				state: SpotCheckState.PASSED,
				completedAt: { $lt: before },
			},
			{ orderBy: { completedAt: 'DESC' } }
		),
	]);
	const passes = [benchmark?.completedAt, spotCheck?.completedAt].filter(
		(passedAt): passedAt is Date => passedAt instanceof Date
	);
	return passes.reduce(
		// biome-ignore lint/complexity/useMathMinMax: Date operands, which Math.max would turn into numbers
		(latest, passedAt) => (passedAt > latest ? passedAt : latest),
		EPOCH
	);
}

interface ChargesRow {
	chargedMicroUsd: string;
}

export async function machineChargesSince(
	manager: EntityManager,
	machineId: string,
	since: Date
): Promise<MicroUsd> {
	const [row] = await manager.execute<ChargesRow[]>(
		`SELECT COALESCE(SUM(${EFFECTIVE_BILLING_LINE_AMOUNT_SQL}), 0)::text AS "chargedMicroUsd"
		   FROM "billing_line_item" line
		  WHERE line."machineId" = ?
		    AND line."periodEnd" > ?`,
		[machineId, since]
	);
	return row ? MicroUsd.parse(row.chargedMicroUsd) : MicroUsd.ZERO;
}

interface SpendRow {
	spendMicroUsd: string;
}

export async function organizationSpendSince(
	manager: EntityManager,
	organizationId: string,
	since: Date
): Promise<MicroUsd> {
	const [row] = await manager.execute<SpendRow[]>(
		`SELECT COALESCE(SUM(line."amountMicroUsd"), 0)::text AS "spendMicroUsd"
		   FROM "billing_line_item" line
		  WHERE line."customerOrganizationId" = ?
		    AND line."periodEnd" > ?`,
		[organizationId, since]
	);
	return row ? MicroUsd.parse(row.spendMicroUsd) : MicroUsd.ZERO;
}

interface BenchmarkDueRow {
	machineId: string;
	trigger: BenchmarkTrigger;
}

const GPU_OFFER_CHANGED_SQL = `(latest.gpu < machine."usableGpuCount"
	OR (latest.gpu > 0 AND NOT machine."gpuOffered"))`;

interface BenchmarkDueWindow {
	now: Date;
	renewalHorizon: Date;
	measuredBefore: Date;
	limit: number;
}

export function findMachinesDueForBenchmark(
	manager: EntityManager,
	window: BenchmarkDueWindow
): Promise<BenchmarkDueRow[]> {
	const idle = computeIdleSql();
	return manager.execute<BenchmarkDueRow[]>(
		`SELECT machine.id AS "machineId",
		        CASE
		          WHEN latest.id IS NULL THEN ?
		          WHEN latest.state = ? THEN ?
		          WHEN machine."inventoryDigest" IS NOT NULL
		               AND machine."inventoryDigest" IS DISTINCT FROM latest."inventoryDigest" THEN ?
		          WHEN ${GPU_OFFER_CHANGED_SQL} THEN ?
		          WHEN latest.state = ? THEN ?
		          ELSE ?
		        END AS "trigger"
		   FROM "machine" machine
		   LEFT JOIN LATERAL (
		     SELECT benchmark.id, benchmark.state, benchmark."nextAttemptAt",
		            benchmark."inventoryDigest", benchmark.release, benchmark.gpu
		       FROM "machine_benchmark" benchmark
		      WHERE benchmark."machineId" = machine.id
		      ORDER BY benchmark."issuedAt" DESC
		      LIMIT 1
		   ) latest ON TRUE
		   LEFT JOIN "machine_benchmark" passed ON passed.id = machine."latestBenchmarkId"
		  WHERE machine.state = ?
		    AND machine."identityKeyId" IS NOT NULL
		    AND (
		      latest.id IS NULL
		      OR (latest.state = ? AND latest."nextAttemptAt" <= ?)
		      OR (latest.state IN (?, ?)
		          AND machine."inventoryDigest" IS NOT NULL
		          AND machine."inventoryDigest" IS DISTINCT FROM latest."inventoryDigest")
		      OR (latest.state IN (?, ?) AND ${GPU_OFFER_CHANGED_SQL})
		      OR (latest.state = ? AND machine."appVersion" IS DISTINCT FROM latest.release)
		      OR (latest.state = ? AND (
		            passed."validUntil" <= ?
		            OR (passed."completedAt" <= ? AND ${idle.sql})
		          ))
		    )
		  ORDER BY machine.id
		  LIMIT ?`,
		[
			BenchmarkTrigger.REGISTRATION,
			BenchmarkState.DEFERRED,
			BenchmarkTrigger.RETRY,
			BenchmarkTrigger.INVENTORY_CHANGE,
			BenchmarkTrigger.INVENTORY_CHANGE,
			BenchmarkState.FAILED,
			BenchmarkTrigger.RELEASE_CHANGE,
			BenchmarkTrigger.RENEWAL,
			MachineState.READY,
			BenchmarkState.DEFERRED,
			window.now,
			BenchmarkState.PASSED,
			BenchmarkState.FAILED,
			BenchmarkState.PASSED,
			BenchmarkState.FAILED,
			BenchmarkState.FAILED,
			BenchmarkState.PASSED,
			window.renewalHorizon,
			window.measuredBefore,
			...idle.bindings,
			window.limit,
		]
	);
}

interface SpotCheckCandidateRow {
	machineId: string;
	tier: MachineTier;
}

export function findSpotCheckCandidates(
	manager: EntityManager,
	checkingOrganizationId: string,
	limit: number
): Promise<SpotCheckCandidateRow[]> {
	return manager.execute<SpotCheckCandidateRow[]>(
		`SELECT machine.id AS "machineId", machine.tier AS "tier"
		   FROM "machine" machine
		   JOIN "machine_listing" listing ON listing."machineId" = machine.id
		   CROSS JOIN LATERAL (
		     SELECT max(past."completedAt") AS "completedAt"
		       FROM "machine_spot_check" past
		      WHERE past."machineId" = machine.id
		   ) last_check
		  WHERE ${RENTER_LISTING_SQL.sql}
		    AND machine."organizationId" <> ?
		    AND machine.state <> ?
		    AND NOT EXISTS (
		      SELECT 1 FROM "machine_spot_check" check_row
		       WHERE check_row."machineId" = machine.id
		         AND check_row.state IN (?, ?)
		    )
		  ORDER BY last_check."completedAt" NULLS FIRST, machine.id
		  LIMIT ?`,
		[
			...RENTER_LISTING_SQL.bindings,
			checkingOrganizationId,
			MachineState.DECOMMISSIONED,
			SpotCheckState.SCHEDULED,
			SpotCheckState.RUNNING,
			limit,
		]
	);
}

interface OrphanedSpotCheckSandboxRow {
	workloadId: string;
}

export async function orphanedSpotCheckSandboxIds(
	manager: EntityManager,
	organizationId: string,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<OrphanedSpotCheckSandboxRow[]>(
		`SELECT workload.id AS "workloadId"
		   FROM "workload"
		   JOIN "machine_spot_check" check_row ON check_row."workloadId" = workload.id
		  WHERE workload."organizationId" = ?
		    AND workload.state <> ?
		    AND workload."desiredState" <> ?
		    AND check_row.state NOT IN (?, ?)
		  ORDER BY workload.id
		  LIMIT ?`,
		[
			organizationId,
			WorkloadState.DESTROYED,
			WorkloadDesiredState.DESTROYED,
			SpotCheckState.SCHEDULED,
			SpotCheckState.RUNNING,
			limit,
		]
	);
	return rows.map((row) => row.workloadId);
}

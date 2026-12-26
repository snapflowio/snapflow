/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SHARED_VCPUS_PER_GUARANTEED_VCPU } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import type { ResourceShapeFields } from '../../common/values/resource-shape.value';
import {
	COMPUTE_HOLDING_RUNTIME_STATES,
	SANDBOX_STATES_CONVERGING,
} from '../../machine/constants/machine-placement.constants';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import type { MachineDemand } from '../../machine/types/machine-scheduling.types';
import { FOOTPRINT_MEBIBYTES_PER_GUEST_GIBIBYTE } from '../../machine/utils/machine-memory.util';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { CAPACITY_HOLD } from '../../workload/values/workload-hold-policy.value';

const WORKLOAD_USAGE_ALIAS = 'workload_usage';
const COMPUTE_HOLD = CAPACITY_HOLD.computeSql(WORKLOAD_USAGE_ALIAS);
const DISK_HOLD = CAPACITY_HOLD.diskSql(WORKLOAD_USAGE_ALIAS);

const OBSERVED_RUNTIME_SQL = `EXISTS (SELECT 1 FROM workload_observed_status observed
	JOIN workload_placement observed_placement ON observed_placement."workloadId" = observed."workloadId"
		AND observed_placement."machineId" = observed."machineId"
		AND observed_placement."assignmentGeneration" = observed."assignmentGeneration"
		AND observed_placement."releasedAt" IS NULL
	WHERE observed."workloadId" = ${WORKLOAD_USAGE_ALIAS}.id
		AND observed."machineId" = ${WORKLOAD_USAGE_ALIAS}."machineId"
		AND observed.state = ANY(ARRAY[?]::workload_runtime_state_enum[]))`;

const COMPUTE_USAGE_SQL = `(${COMPUTE_HOLD.sql} OR (${WORKLOAD_USAGE_ALIAS}."pausedForPayment" AND ${WORKLOAD_USAGE_ALIAS}."desiredState" <> ?) OR ${OBSERVED_RUNTIME_SQL})`;
const COMPUTE_USAGE_BINDINGS = [
	...COMPUTE_HOLD.bindings,
	WorkloadDesiredState.DESTROYED,
	COMPUTE_HOLDING_RUNTIME_STATES,
];

const VOLUME_DISK_SQL = `(SELECT COALESCE(SUM(GREATEST(volume."sizeGiB", volume."targetSizeGiB")), 0)
	FROM volume WHERE volume."homeMachineId" = machine.id AND volume.state <> '${VolumeState.DELETED}')`;

export interface SqlFragment {
	sql: string;
	bindings: unknown[];
}

interface WorkloadDemand extends Omit<MachineDemand, 'replicas'> {
	customerOrganizationId: string | null;
	interruptible: boolean;
}

interface WorkloadGateOptions {
	disk?: SqlFragment;
	replicas?: number;
	companions?: readonly MachineDemand[];
}

const EVERY_WORKLOAD: SqlFragment = { sql: 'TRUE', bindings: [] };

const ON_DEMAND_COMPUTE: SqlFragment = {
	sql: `NOT ${WORKLOAD_USAGE_ALIAS}."placementInterruptible"`,
	bindings: [],
};

export function workloadsExcept(workloadIds: readonly string[]): SqlFragment {
	return workloadIds.length === 0
		? EVERY_WORKLOAD
		: {
				sql: `${WORKLOAD_USAGE_ALIAS}.id <> ALL(ARRAY[?]::varchar[])`,
				bindings: [workloadIds],
			};
}

export function countedCompute(
	interruptible: boolean,
	counted: SqlFragment = EVERY_WORKLOAD
): SqlFragment {
	if (interruptible) return counted;
	return {
		sql: `(${ON_DEMAND_COMPUTE.sql} AND ${counted.sql})`,
		bindings: [...ON_DEMAND_COMPUTE.bindings, ...counted.bindings],
	};
}

export function computeExcluding(workloadIds: readonly string[]): SqlFragment {
	return {
		sql: `NOT (${WORKLOAD_USAGE_ALIAS}.id = ANY(ARRAY[?]::varchar[]) OR ${WORKLOAD_USAGE_ALIAS}."preemptedAt" IS NOT NULL)`,
		bindings: [workloadIds],
	};
}

export function memoryFootprintSql(guestGiB: string): string {
	return `(${guestGiB} * ${FOOTPRINT_MEBIBYTES_PER_GUEST_GIBIBYTE} + machine."vmMemoryOverheadMiB")`;
}

function cpuFootprintSql(vcpus: string): string {
	return `(CEIL(${vcpus}::numeric / machine."vcpuGranularity") * machine."vcpuGranularity")`;
}

function sharedCpuFootprintSql(vcpus: string): string {
	return cpuFootprintSql(
		`(${vcpus} / ${SHARED_VCPUS_PER_GUARANTEED_VCPU}::numeric)`
	);
}

const SHARES_CPU_SQL = `${WORKLOAD_USAGE_ALIAS}."cpuClass" = '${CpuClass.SHARED}'`;
const CORE_POOL_SQL = `CASE WHEN NOT machine."sharesCoresAcrossTeams" THEN ${WORKLOAD_USAGE_ALIAS}."organizationId" END`;

function sharedCpuLoadSql(counted: string): string {
	return `(SELECT COALESCE(SUM(${sharedCpuFootprintSql('core_pool.vcpus')}), 0)
		FROM (SELECT SUM(workload_usage.cpu) AS vcpus
			FROM workload workload_usage
			WHERE workload_usage."machineId" = machine.id AND ${SHARES_CPU_SQL} AND ${counted}
			GROUP BY ${CORE_POOL_SQL}) core_pool)`;
}

function gpuLoadSql(holdersOfOtherCards: string): string {
	return `workload_usage.gpu - cardinality(array_positions(machine."${holdersOfOtherCards}", workload_usage.id::text))`;
}

interface MachineLoadOptions {
	disk?: SqlFragment;
	customerOrganizationId?: string | null;
}

function machineLoad(
	compute: SqlFragment,
	{
		disk = EVERY_WORKLOAD,
		customerOrganizationId = null,
	}: MachineLoadOptions = {}
): SqlFragment {
	const counted = `${COMPUTE_USAGE_SQL} AND ${compute.sql}`;
	const released = `${COMPUTE_USAGE_SQL} AND NOT (${compute.sql})`;
	const countedBindings = [...COMPUTE_USAGE_BINDINGS, ...compute.bindings];
	return {
		sql: `SELECT
		COALESCE(SUM(${cpuFootprintSql('workload_usage.cpu')}) FILTER (WHERE NOT ${SHARES_CPU_SQL} AND ${counted}), 0)
			+ ${sharedCpuLoadSql(counted)} AS cpu,
		COALESCE(SUM(workload_usage.cpu) FILTER (WHERE ${SHARES_CPU_SQL} AND ${counted}
			AND (machine."sharesCoresAcrossTeams" OR workload_usage."organizationId" = ?)), 0) AS joined_vcpus,
		COALESCE(SUM(${memoryFootprintSql('workload_usage.mem')}) FILTER (WHERE ${counted}), 0) AS memory,
		COALESCE(SUM(${memoryFootprintSql('workload_usage.mem')}) FILTER (WHERE ${released}), 0) AS released_memory,
		COALESCE(SUM(workload_usage.disk) FILTER (WHERE ${DISK_HOLD.sql} AND ${disk.sql}), 0) AS disk,
		${VOLUME_DISK_SQL} AS volume_disk,
		COALESCE(SUM(${gpuLoadSql('unusableGpuHolders')}) FILTER (WHERE ${counted}), 0) AS gpu,
		COALESCE(SUM(${gpuLoadSql('offDemandGpuHolders')}) FILTER (WHERE ${counted}), 0) AS on_demand_gpu,
		COUNT(*) FILTER (WHERE workload_usage.state = ANY(ARRAY[?]::workload_state_enum[])) AS converging
	FROM workload workload_usage WHERE workload_usage."machineId" = machine.id`,
		bindings: [
			...countedBindings,
			...countedBindings,
			...countedBindings,
			customerOrganizationId,
			...countedBindings,
			...countedBindings,
			...DISK_HOLD.bindings,
			...disk.bindings,
			...countedBindings,
			...countedBindings,
			SANDBOX_STATES_CONVERGING,
		],
	};
}

const MACHINE_LOAD = machineLoad(EVERY_WORKLOAD);

export const MACHINE_LOAD_SQL = MACHINE_LOAD.sql;

export const MACHINE_LOAD_BINDINGS = MACHINE_LOAD.bindings;

export const CAPACITY_CPU_SQL =
	'LEAST(machine.cpu, COALESCE(machine."measuredVcpu", machine.cpu))';
const CAPACITY_MEMORY_SQL = `LEAST(machine."allocatableMemoryMiB", COALESCE(${memoryFootprintSql('machine."measuredMemoryGib"')}, machine."allocatableMemoryMiB"))`;
const SUPPORT_CPU_SQL = 'machine."currentSupportCpu"';
const SUPPORT_MEMORY_SQL = 'machine."currentSupportMemoryMiB"';
const SUPPORT_DISK_SQL =
	'(machine."currentSupportDiskGiB" + fit_load.volume_disk)';
const CAPACITY_DISK_SQL = `LEAST(machine."diskGiB", COALESCE(machine."measuredDiskGib", machine."diskGiB"))`;
export const USABLE_GPU_COUNT_SQL =
	'LEAST(machine."gpuCount", machine."usableGpuCount")';
const ON_DEMAND_GPU_COUNT_SQL =
	'LEAST(machine."gpuCount", machine."onDemandGpuCount")';

function freeGpuCountSql(interruptible: boolean): string {
	return interruptible
		? `${USABLE_GPU_COUNT_SQL} - fit_load.gpu`
		: `${ON_DEMAND_GPU_COUNT_SQL} - fit_load.on_demand_gpu`;
}
const PERCENT = 100;
const NOTHING_RELEASED = '0';

function committedSql(
	reserved: string,
	released: string,
	usagePercentage: string,
	allocated: string,
	capacity: string
): string {
	return `GREATEST(${reserved}, ${usagePercentage} / ${PERCENT}.0 * ${capacity} - ${released} + GREATEST(0, ${reserved} + ${released} - ${allocated}))`;
}

function gpuReserveSql(capacity: string): string {
	return `COALESCE(GREATEST(0, ${USABLE_GPU_COUNT_SQL} - fit_load.gpu - ?) * ${capacity} / NULLIF(machine."gpuCount", 0), 0)`;
}

const COMMITTED_MEMORY_SQL = committedSql(
	`(fit_load.memory + ${SUPPORT_MEMORY_SQL})`,
	'fit_load.released_memory',
	'machine."currentMemoryUsagePercentage"',
	'machine."currentAllocatedMemoryMiB"',
	CAPACITY_MEMORY_SQL
);

const COMMITTED_DISK_SQL = committedSql(
	`(fit_load.disk + ${SUPPORT_DISK_SQL})`,
	NOTHING_RELEASED,
	'machine."currentDiskUsagePercentage"',
	'machine."currentAllocatedDiskGiB"',
	CAPACITY_DISK_SQL
);

function total(
	demands: readonly MachineDemand[],
	amount: (shape: ResourceShapeFields) => number
): number {
	return demands.reduce(
		(sum, { shape, replicas }) => sum + amount(shape) * replicas,
		0
	);
}

function addedCpu(demands: readonly MachineDemand[]): SqlFragment {
	const shared = total(
		demands.filter(({ cpuClass }) => cpuClass === CpuClass.SHARED),
		({ cpu }) => cpu
	);
	const dedicated = demands.filter(
		({ cpuClass }) => cpuClass !== CpuClass.SHARED
	);
	return {
		sql: [
			`${sharedCpuFootprintSql('(fit_load.joined_vcpus + ?)')} - ${sharedCpuFootprintSql('fit_load.joined_vcpus')}`,
			...dedicated.map(() => `? * ${cpuFootprintSql('?')}`),
		].join(' + '),
		bindings: [
			shared,
			...dedicated.flatMap(({ replicas, shape }) => [replicas, shape.cpu]),
		],
	};
}

function addedMemory(demands: readonly MachineDemand[]): SqlFragment {
	return {
		sql: demands.map(() => `? * ${memoryFootprintSql('?')}`).join(' + '),
		bindings: demands.flatMap(({ replicas, shape }) => [
			replicas,
			shape.memoryGiB,
		]),
	};
}

function fitSql(
	load: SqlFragment,
	cpu: SqlFragment,
	memory: SqlFragment,
	interruptible: boolean
): string {
	return `EXISTS (SELECT 1 FROM (${load.sql}) fit_load
	WHERE fit_load.cpu + ${SUPPORT_CPU_SQL} + ${cpu.sql} + ${gpuReserveSql(CAPACITY_CPU_SQL)} <= ${CAPACITY_CPU_SQL}
		AND ${COMMITTED_MEMORY_SQL} + ${memory.sql} + ${gpuReserveSql(CAPACITY_MEMORY_SQL)} <= ${CAPACITY_MEMORY_SQL}
		AND ${COMMITTED_DISK_SQL} + ? <= ${CAPACITY_DISK_SQL}
		AND (? = 0 OR ? <= ${freeGpuCountSql(interruptible)}))`;
}

function wholeMachineFitSql(load: SqlFragment): string {
	return `EXISTS (SELECT 1 FROM (${load.sql}) fit_load
	WHERE fit_load.cpu = 0 AND fit_load.memory = 0 AND fit_load.gpu = 0
		AND ${SUPPORT_CPU_SQL} = 0 AND ${SUPPORT_MEMORY_SQL} = 0
		AND fit_load.converging = 0
		AND (NOT machine."gpuOffered" OR ${ON_DEMAND_GPU_COUNT_SQL} = machine."gpuCount")
		AND ? <= ${ON_DEMAND_GPU_COUNT_SQL}
		AND ${COMMITTED_DISK_SQL} + ? <= ${CAPACITY_DISK_SQL})`;
}

const NOT_RENTED_WHOLE_SQL = `NOT EXISTS (SELECT 1 FROM workload workload_usage
	WHERE workload_usage."machineId" = machine.id
		AND workload_usage."placementWholeMachine"
		AND ${COMPUTE_USAGE_SQL})`;

const COMPUTE_IDLE_SQL = `NOT EXISTS (SELECT 1 FROM workload workload_usage
	WHERE workload_usage."machineId" = machine.id
		AND ${COMPUTE_USAGE_SQL})`;

export function hostGateSql(): SqlFragment {
	return {
		sql: `machine.state = ? AND machine.unschedulable = false AND machine.draining = false
			AND machine."sessionExpiresAt" > transaction_timestamp()`,
		bindings: [MachineState.READY],
	};
}

export function workloadGateSql(
	{ shape, cpuClass, customerOrganizationId, interruptible }: WorkloadDemand,
	compute: SqlFragment,
	{ disk, replicas = 1, companions = [] }: WorkloadGateOptions = {}
): SqlFragment {
	const load = machineLoad(compute, { disk, customerOrganizationId });
	const demands = [{ shape, cpuClass, replicas }, ...companions];
	const cpu = addedCpu(demands);
	const memory = addedMemory(demands);
	const gpu = total(demands, (demand) => demand.gpu);
	const usedGpuShares = Math.max(gpu, 1);
	return {
		sql: fitSql(load, cpu, memory, interruptible),
		bindings: [
			...load.bindings,
			...cpu.bindings,
			usedGpuShares,
			...memory.bindings,
			usedGpuShares,
			total(demands, ({ diskGiB }) => diskGiB),
			gpu,
			gpu,
		],
	};
}

export function wholeMachineGateSql(
	{ diskGiB, gpu }: Pick<ResourceShapeFields, 'diskGiB' | 'gpu'>,
	compute: SqlFragment
): SqlFragment {
	const load = machineLoad(compute);
	return {
		sql: wholeMachineFitSql(load),
		bindings: [...load.bindings, gpu, diskGiB],
	};
}

export function computeIdleSql(): SqlFragment {
	return { sql: COMPUTE_IDLE_SQL, bindings: [...COMPUTE_USAGE_BINDINGS] };
}

export function notRentedWholeSql(): SqlFragment {
	return { sql: NOT_RENTED_WHOLE_SQL, bindings: [...COMPUTE_USAGE_BINDINGS] };
}

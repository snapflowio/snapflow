/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ResourceShape } from '../../common/values/resource-shape.value';
import type { Continent } from '../../location/enums/continent.enum';
import type { GetMachineParams } from '../../machine/types/machine-scheduling.types';
import type { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { currentAssessmentSql } from '../../marketplace/queries/machine-assessment.query';
import {
	CAPACITY_CPU_SQL,
	countedCompute,
	MACHINE_LOAD_BINDINGS,
	MACHINE_LOAD_SQL,
	memoryFootprintSql,
	notRentedWholeSql,
	type SqlFragment,
	USABLE_GPU_COUNT_SQL,
	wholeMachineGateSql,
	workloadGateSql,
	workloadsExcept,
} from '../../marketplace/queries/machine-eligibility.query';
import {
	OFFER_CARD_COLUMNS_SQL,
	type OfferCardRow,
} from '../../marketplace/queries/offer-card-columns.query';
import { isInterruptiblePlacement } from '../utils/workload-placement.util';
import {
	conjunction,
	type GpuGateParams,
	gpuGate,
	gpuMemoryGate,
	INTERRUPTIBLE_GATE,
	locality,
	marketplaceGate,
	NO_GATE,
	placementHostGate,
	placementPolicyGate,
	runtimeGate,
	TRAFFIC_CAP_GATE,
} from './machine-candidate-gates.query';

export interface MachineCandidateRow extends OfferCardRow {
	id: string;
	country: string | null;
	continent: Continent | null;
	region: string | null;
	latitude: number | null;
	longitude: number | null;
	host_organization_id: string;
	tier: MachineTier;
	snapshot_present: number;
	template_prepared: number;
	gpu_type_priority: number;
	success_mass: number;
	failure_mass: number;
	load_cpu: number;
	load_gpu: number;
	capacity_cpu: number;
	capacity_gpu: number;
}

export function requestedShape(params: GetMachineParams): ResourceShape {
	return ResourceShape.of({
		cpu: params.cpu ?? 0,
		memoryGiB: params.memoryGiB ?? 0,
		diskGiB: params.diskGiB ?? 0,
		gpu: params.gpu,
	});
}

export function admittedShape(params: GetMachineParams): ResourceShape {
	return ResourceShape.of({
		cpu: params.cpu ?? 0,
		memoryGiB: params.memoryGiB ?? 0,
		diskGiB: (params.diskGiB ?? 0) + (params.transientDiskGiB ?? 0),
		gpu: params.gpu,
	});
}

export type PlacementScope = Pick<
	GetMachineParams,
	'customerOrganizationId' | 'placement' | 'placementPolicy'
>;

export type GpuPlacementScope = PlacementScope & GpuGateParams;

const OFFERS_GPU_GATE: SqlFragment = {
	sql: 'machine."gpuOffered"',
	bindings: [],
};

const HEADLESS_GPU_GATE: SqlFragment = {
	sql: `machine."gpuCards" @> '${JSON.stringify([{ drawsScreen: false }])}'::jsonb`,
	bindings: [],
};

function gpuSupplyGates(params: GpuPlacementScope): SqlFragment[] {
	const { gate } = gpuGate(params);
	if (params.gpu === 0) return [gate];
	return [
		gate,
		{ sql: 'machine."gpuCount" >= ?', bindings: [params.gpu] },
		gpuMemoryGate(params.placement),
		OFFERS_GPU_GATE,
		isInterruptiblePlacement(params.placement)
			? INTERRUPTIBLE_GATE
			: HEADLESS_GPU_GATE,
	];
}

export function gpuPlacementScopeQuery(params: GpuPlacementScope): SqlFragment {
	return placementScopeQuery(params, gpuSupplyGates(params));
}

export function fittingMachineScopeQuery(
	params: GetMachineParams
): SqlFragment {
	const shape = admittedShape(params);
	return placementScopeQuery(params, [
		{
			sql: `machine.cpu >= ? AND machine."diskGiB" >= ?
				AND machine."allocatableMemoryMiB" >= ${memoryFootprintSql('?')}`,
			bindings: [shape.cpu, shape.diskGiB, shape.memoryGiB],
		},
		...gpuSupplyGates(params),
	]);
}

export function placementScopeQuery(
	params: PlacementScope,
	gates: readonly SqlFragment[] = []
): SqlFragment {
	const where = conjunction([
		{
			sql: 'machine.unschedulable = false AND machine.draining = false',
			bindings: [],
		},
		marketplaceGate(params.customerOrganizationId, params.placement),
		placementPolicyGate(params),
		...gates,
	]);
	return {
		sql: `SELECT EXISTS (
				SELECT 1 FROM machine
				JOIN machine_listing listing ON listing."machineId" = machine.id
				WHERE ${where.sql}
			) AS exists`,
		bindings: where.bindings,
	};
}

export function placementPolicyMachineQuery(
	params: Pick<GetMachineParams, 'placementPolicy'>,
	machineId: string
): SqlFragment {
	const policy = placementPolicyGate(params);
	return {
		sql: `SELECT EXISTS (
				SELECT 1 FROM machine WHERE machine.id = ? AND ${conjunction([policy]).sql}
			) AS exists`,
		bindings: [machineId, ...policy.bindings],
	};
}

export function machineCandidatesQuery(
	params: GetMachineParams,
	machineIds?: readonly string[],
	exportGate: SqlFragment = NO_GATE
): SqlFragment {
	const local = locality(params);
	const gpu = gpuGate(params);
	const shape = admittedShape(params);
	const interruptible = isInterruptiblePlacement(params.placement);
	const kept = workloadsExcept(params.releasedWorkloadIds ?? []);
	const compute = countedCompute(interruptible, kept);
	const where = conjunction([
		placementHostGate(params, machineIds),
		marketplaceGate(params.customerOrganizationId, params.placement),
		placementPolicyGate(params),
		exportGate,
		local.gate,
		runtimeGate(params),
		gpu.gate,
		gpuMemoryGate(params.placement),
		params.placement.wholeMachine
			? wholeMachineGateSql(shape, compute)
			: workloadGateSql({ ...params, shape, interruptible }, compute, {
					disk: kept,
					replicas: params.replicas,
					companions: params.companions,
				}),
		notRentedWholeSql(),
		interruptible ? INTERRUPTIBLE_GATE : NO_GATE,
		params.resident ? NO_GATE : TRAFFIC_CAP_GATE,
	]);
	return {
		sql: `SELECT machine.id, machine.country, machine.continent, machine.region,
				machine.latitude, machine.longitude,
				machine."organizationId" AS host_organization_id, machine.tier,
				listing."currentPriceCardId" AS price_card_id,
				${OFFER_CARD_COLUMNS_SQL},
				${local.snapshotPresent} AS snapshot_present,
				${local.templatePrepared.sql} AS template_prepared,
				${gpu.priority.sql} AS gpu_type_priority,
				assessment."successMass" AS success_mass,
				assessment."failureMass" AS failure_mass,
				load.cpu AS load_cpu, load.gpu AS load_gpu,
				${CAPACITY_CPU_SQL} AS capacity_cpu,
				${USABLE_GPU_COUNT_SQL} AS capacity_gpu
			FROM machine
			JOIN machine_listing listing ON listing."machineId" = machine.id
			LEFT JOIN machine_price_card card ON card.id = listing."currentPriceCardId"
			JOIN machine_assessment assessment ON assessment."machineId" = machine.id
				AND ${currentAssessmentSql('assessment', 'machine')}
			CROSS JOIN LATERAL (${MACHINE_LOAD_SQL}) load
			${local.join.sql}
			WHERE ${where.sql}
			ORDER BY gpu_type_priority ASC, machine.id ASC`,
		bindings: [
			...local.templatePrepared.bindings,
			...gpu.priority.bindings,
			...MACHINE_LOAD_BINDINGS,
			...local.join.bindings,
			...where.bindings,
		],
	};
}

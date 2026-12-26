/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { placementPriceTerms } from '../../billing/utils/placement-pricing.util';
import { mapSequentially } from '../../common/utils/concurrency/sequential-async.util';
import type { ResourceShape } from '../../common/values/resource-shape.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { observeOperation } from '../../infra/logging/utils/operation-observability.util';
import {
	type PublicLocationDto,
	toPublicLocationDto,
} from '../../location/dto/location.dto';
import {
	geoPoint,
	proximityBand,
} from '../../location/utils/geo-distance.util';
import { locationPreferenceRank } from '../../location/utils/location-constraint.util';
import { Machine } from '../../machine/entities/machine.entity';
import type {
	GetMachineParams,
	MachineComputeShape,
	PlacementRequest,
} from '../../machine/types/machine-scheduling.types';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';
import type {
	LinePrice,
	PriceTerms,
} from '../../marketplace/types/pricing.types';
import { offerCard } from '../../marketplace/utils/listings/machine-browse.util';
import {
	type PlatformFees,
	runningHourlyPrice,
} from '../../marketplace/utils/pricing/pricing.util';
import { shapeFits } from '../../marketplace/utils/pricing/slice-pricing.util';
import { SettingsService } from '../../settings/services/settings.service';
import { PlacementLocality } from '../../workload/enums/placement-locality.enum';
import { GpuExportRestrictedException } from '../exceptions/gpu-export-restricted.exception';
import { NoAvailableMachineError } from '../exceptions/no-available-machine.exception';
import {
	gpuExportGate,
	isGpuRestrictedCustomer,
} from '../queries/gpu-export-restriction.query';
import {
	admittedShape,
	fittingMachineScopeQuery,
	type GpuPlacementScope,
	gpuPlacementScopeQuery,
	type MachineCandidateRow,
	machineCandidatesQuery,
	placementPolicyMachineQuery,
	placementScopeQuery,
	requestedShape,
} from '../queries/machine-candidates.query';
import {
	currentAssessmentExists,
	schedulableMachineExists,
} from '../queries/machine-scheduling.query';
import { ownerPlacementPolicy } from '../queries/project-placement-policy.query';
import {
	placementReliabilityBasisPoints,
	type RankablePlacement,
	rankPlacements,
} from '../utils/placement-ranking.util';
import { isInterruptiblePlacement } from '../utils/workload-placement.util';

type PlacementPolicyScope = Pick<
	GetMachineParams,
	'ownerKind' | 'ownerId' | 'placementPolicy'
>;

export interface PlacementCandidate extends RankablePlacement {
	location: PublicLocationDto | null;
	hostOrganizationId: string;
	priceCardId: string;
	terms: PriceTerms;
	shape: ResourceShape;
	hourly: LinePrice;
	wholeMachineShape: MachineComputeShape | null;
}

function rowNearness(
	row: MachineCandidateRow,
	placement: PlacementRequest
): Pick<RankablePlacement, 'locationPreference' | 'proximityBand'> {
	if (placement.kind === PlacementKind.PINNED) {
		return { locationPreference: 0, proximityBand: 0 };
	}
	const area =
		row.country && row.continent
			? { country: row.country, continent: row.continent }
			: null;
	return {
		locationPreference: locationPreferenceRank(placement.locations, area),
		proximityBand: proximityBand(placement.origin, geoPoint(row)),
	};
}

function rowLocality(row: MachineCandidateRow): PlacementLocality {
	if (Number(row.template_prepared) > 0) return PlacementLocality.PREPARED;
	return Number(row.snapshot_present) > 0
		? PlacementLocality.PRESENT
		: PlacementLocality.REMOTE;
}

function placementCandidate(
	row: MachineCandidateRow,
	params: GetMachineParams,
	fees: PlatformFees
): PlacementCandidate | null {
	const shape = requestedShape(params);
	const card = offerCard(row);
	const { wholeMachine } = params.placement;
	if (
		row.price_card_id === null ||
		card === null ||
		!(wholeMachine || shapeFits(card, shape))
	) {
		return null;
	}
	const terms = placementPriceTerms(card, shape, fees, {
		wholeMachine,
		interruptible: isInterruptiblePlacement(params.placement),
		cpuClass: params.cpuClass,
	});
	const hourly = runningHourlyPrice(terms, shape);
	return {
		machineId: row.id,
		location: toPublicLocationDto(row),
		...rowNearness(row, params.placement),
		hostOrganizationId: row.host_organization_id,
		priceCardId: row.price_card_id,
		terms,
		shape,
		hourly,
		wholeMachineShape: wholeMachine
			? { cpu: card.vcpu, memoryGiB: card.memoryGib, gpu: card.gpuCount }
			: null,
		hourlyGrossMicroUsd: hourly.priceMicroUsd,
		gpuTypePriority: Number(row.gpu_type_priority),
		reliabilityBasisPoints: placementReliabilityBasisPoints(
			Number(row.success_mass),
			Number(row.failure_mass)
		),
		loadBasisPoints: loadBasisPoints(row, params.gpu > 0),
		locality: rowLocality(row),
	};
}

const LOAD_SCALE = 10_000;

function loadBasisPoints(
	row: Pick<
		MachineCandidateRow,
		'load_cpu' | 'load_gpu' | 'capacity_cpu' | 'capacity_gpu'
	>,
	gpu: boolean
): number {
	const used = Number(gpu ? row.load_gpu : row.load_cpu);
	const capacity = Number(gpu ? row.capacity_gpu : row.capacity_cpu);
	return capacity > 0 ? Math.floor((LOAD_SCALE * used) / capacity) : 0;
}

@Injectable()
export class MachineSchedulingService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly config: TypedConfigService
	) {}

	async withPlacementPolicy<Params extends PlacementPolicyScope>(
		params: Params,
		manager: EntityManager = this.entityManager
	): Promise<Params> {
		if (params.placementPolicy !== undefined) return params;
		const { ownerKind, ownerId } = params;
		return {
			...params,
			placementPolicy:
				ownerKind && ownerId
					? await ownerPlacementPolicy(manager, ownerKind, ownerId)
					: null,
		};
	}

	async machineMeetsPlacementPolicy(
		params: GetMachineParams,
		machineId: string,
		manager: EntityManager = this.entityManager
	): Promise<boolean> {
		const resolved = await this.withPlacementPolicy(params, manager);
		return this.machineExists(
			placementPolicyMachineQuery(resolved, machineId),
			manager
		);
	}

	async eligibleMachines(
		unresolved: GetMachineParams,
		manager: EntityManager = this.entityManager,
		machineIds?: readonly string[]
	): Promise<PlacementCandidate[]> {
		const params = await this.withPlacementPolicy(unresolved, manager);
		const candidates = await this.exportableCandidates(
			params,
			manager,
			machineIds
		);
		if (
			candidates.length === 0 &&
			(await this.exportGateRefuses(params, manager, machineIds))
		) {
			throw new GpuExportRestrictedException();
		}
		return candidates;
	}

	private exportableCandidates(
		params: GetMachineParams,
		manager: EntityManager,
		machineIds?: readonly string[]
	): Promise<PlacementCandidate[]> {
		return this.candidates(
			params,
			manager,
			machineIds,
			gpuExportGate(
				params.customerOrganizationId,
				this.config.get('sanctions.gpuRestrictedCustomerCountries')
			)
		);
	}

	private async exportGateRefuses(
		params: GetMachineParams,
		manager: EntityManager,
		machineIds?: readonly string[]
	): Promise<boolean> {
		if (params.gpu <= 0) return false;
		const restricted = await isGpuRestrictedCustomer(
			manager,
			params.customerOrganizationId,
			this.config.get('sanctions.gpuRestrictedCustomerCountries')
		);
		if (!restricted) return false;
		const ungated = await this.candidates(params, manager, machineIds);
		return ungated.length > 0;
	}

	private async candidates(
		params: GetMachineParams,
		manager: EntityManager,
		machineIds?: readonly string[],
		exportGate?: SqlFragment
	): Promise<PlacementCandidate[]> {
		const query = machineCandidatesQuery(params, machineIds, exportGate);
		const rows = await observeOperation(
			'sandbox.scheduling.candidates',
			{
				'sandbox.mode': params.mode ?? 'unspecified',
				'sandbox.gpu_requested': params.gpu > 0,
				'sandbox.placement_kind': params.placement.kind,
				'sandbox.template_locality_required': params.snapshotRef !== undefined,
			},
			() => manager.execute<MachineCandidateRow[]>(query.sql, query.bindings)
		);
		const fees = await this.settings.get();
		return rows.flatMap((row) => {
			const candidate = placementCandidate(row, params, fees);
			return candidate ? [candidate] : [];
		});
	}

	async rank(
		params: GetMachineParams,
		manager: EntityManager = this.entityManager
	): Promise<PlacementCandidate[]> {
		const eligible = await this.eligibleMachines(params, manager);
		return rankPlacements(
			eligible,
			params.placement.kind === PlacementKind.FLEXIBLE ? params.placement : {}
		);
	}

	async findMachineForAll(
		members: readonly GetMachineParams[]
	): Promise<string | null> {
		const demands = members.map((member) => ({
			shape: admittedShape(member),
			cpuClass: member.cpuClass,
			replicas: member.replicas ?? 1,
		}));
		const affordable = await mapSequentially(members, async (member, index) => {
			const ranked = await this.rank({
				...member,
				companions: demands.toSpliced(index, 1),
			});
			const { maxHourlyPriceMicroUsd: maximum } = member.placement;
			return ranked
				.filter(
					({ hourlyGrossMicroUsd }) =>
						maximum === undefined || hourlyGrossMicroUsd.atMost(maximum)
				)
				.map(({ machineId }) => machineId);
		});
		const [first = [], ...others] = affordable;
		return (
			first.find((machineId) =>
				others.every((machineIds) => machineIds.includes(machineId))
			) ?? null
		);
	}

	async findBestMachine(
		params: GetMachineParams,
		manager: EntityManager = this.entityManager
	): Promise<Machine | null> {
		const [best] = await this.rank(params, manager);
		return best ? manager.findOneOrFail(Machine, { id: best.machineId }) : null;
	}

	async findBestAvailableMachine(params: GetMachineParams): Promise<Machine> {
		const machine = await this.findBestMachine(params);
		if (!machine) {
			throw new NoAvailableMachineError(params);
		}
		return machine;
	}

	async machineAccepts(
		machineId: string,
		params: GetMachineParams
	): Promise<boolean> {
		const accepting = await this.exportableCandidates(
			await this.withPlacementPolicy(params),
			this.entityManager,
			[machineId]
		);
		return accepting.length > 0;
	}

	async hasSchedulableMachine(): Promise<boolean> {
		return schedulableMachineExists(this.entityManager);
	}

	async placementCanEverBeMet(
		params: GpuPlacementScope & PlacementPolicyScope
	): Promise<boolean> {
		return this.machineExists(
			gpuPlacementScopeQuery(await this.withPlacementPolicy(params))
		);
	}

	async machineCouldFit(params: GetMachineParams): Promise<boolean> {
		return this.machineExists(
			fittingMachineScopeQuery(await this.withPlacementPolicy(params))
		);
	}

	async gpuCanNeverBeMet(
		unresolved: GpuPlacementScope & PlacementPolicyScope
	): Promise<boolean> {
		const params = await this.withPlacementPolicy(unresolved);
		return (
			(await this.machineExists(placementScopeQuery(params))) &&
			!(await this.machineExists(gpuPlacementScopeQuery(params)))
		);
	}

	machineIsEligible(machineId: string): Promise<boolean> {
		return currentAssessmentExists(this.entityManager, machineId);
	}

	private async machineExists(
		query: SqlFragment,
		manager: EntityManager = this.entityManager
	): Promise<boolean> {
		const [row] = await manager.execute<{ exists: boolean }[]>(
			query.sql,
			query.bindings
		);
		return row?.exists === true;
	}
}

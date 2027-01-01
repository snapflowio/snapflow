/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PlacementBillingCapacityService } from '../../billing/services/placement/placement-billing-capacity.service';
import { MINIMUM_FUNDING_CHANGE } from '../../billing/utils/funding/funding-change.util';
import { placementPriceTerms } from '../../billing/utils/placement-pricing.util';
import { withBuilderRoom } from '../../build/utils/builder-room.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { geoPoint } from '../../location/utils/geo-distance.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import type {
	CustomerMachineParams,
	GetMachineParams,
} from '../../machine/types/machine-scheduling.types';
import { RETIRED_MACHINE_STATES } from '../../machine/utils/machine-lock.util';
import { largestGuestMemoryGiB } from '../../machine/utils/machine-memory.util';
import { isolatesWithContainers } from '../../machine/utils/machine-tenancy.util';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { MachinePriceCard } from '../../marketplace/entities/machine-price-card.entity';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { MachineUnavailableReason } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import type { PriceTermsUnavailableError } from '../../marketplace/exceptions/price-terms-unavailable.exception';
import { findCurrentMachineAssessment } from '../../marketplace/queries/machine-assessment.query';
import type { PriceTerms } from '../../marketplace/types/pricing.types';
import { machineOpenTo } from '../../marketplace/utils/listings/listing-offer.util';
import { runningHourlyPrice } from '../../marketplace/utils/pricing/pricing.util';
import { shapeFits } from '../../marketplace/utils/pricing/slice-pricing.util';
import { SettingsService } from '../../settings/services/settings.service';
import { Volume } from '../../volume/entities/volume.entity';
import { MACHINE_ALTERNATIVE_LIMIT } from '../../workload/constants/workload-placement.constants';
import type { PlacementAlternativeDto } from '../../workload/dto/quote.dto';
import type { Workload } from '../../workload/entities/workload.entity';
import type { GuestCapability } from '../../workload/enums/guest-capability.enum';
import { PlacementLocality } from '../../workload/enums/placement-locality.enum';
import { MachineUnavailableException } from '../exceptions/machine-unavailable.exception';
import { takesCpuWork } from '../queries/cpu-work-gate.query';
import {
	admittedShape,
	requestedShape,
} from '../queries/machine-candidates.query';
import { takesMovedVolumes } from '../queries/moved-volume-gate.query';
import { isInterruptiblePlacement } from '../utils/workload-placement.util';
import { workloadSchedulingParameters } from '../utils/workload-scheduling.util';
import {
	MachineSchedulingService,
	type PlacementCandidate,
} from './machine-scheduling.service';

interface PinnedMachineTerms {
	machine: Machine;
	priceCardId: string | null;
	terms: PriceTerms | null;
}

function fitsWhenEmpty(machine: Machine, params: GetMachineParams): boolean {
	const shape = admittedShape(params);
	return (
		shape.diskGiB <= machine.diskGiB &&
		shapeFits(
			{
				vcpu: machine.cpu,
				memoryGib: largestGuestMemoryGiB(machine),
				gpuCount: machine.gpuCount,
			},
			shape
		)
	);
}

async function gpuUnavailableReason(
	manager: EntityManager,
	machine: Machine,
	params: CustomerMachineParams
): Promise<MachineUnavailableReason | null> {
	if (params.gpu === 0) {
		return (await takesCpuWork(manager, params, machine.id))
			? null
			: MachineUnavailableReason.GPU_ONLY;
	}
	if (!machine.gpuOffered || machine.usableGpuCount === 0) {
		return MachineUnavailableReason.GPU_STOPPED;
	}
	return isInterruptiblePlacement(params.placement) ||
		machine.onDemandGpuCount > 0
		? null
		: MachineUnavailableReason.INTERRUPTIBLE_ONLY;
}

function suppliesCapabilities(
	{ runtimeCapabilities }: Pick<Machine, 'runtimeCapabilities'>,
	capabilities: readonly GuestCapability[]
): boolean {
	const supplied = new Set(
		runtimeCapabilities?.platformArtifacts.flatMap(
			(artifact) => artifact.capabilities
		)
	);
	return capabilities.every((capability) => supplied.has(capability));
}

async function unmetRequirement(
	manager: EntityManager,
	machine: Machine,
	params: GetMachineParams
): Promise<MachineUnavailableReason | null> {
	const { volumeIds = [], capabilities = [], placement } = params;
	if (isolatesWithContainers(machine) && !placement.allowContainerIsolation) {
		return MachineUnavailableReason.ISOLATION_NOT_ALLOWED;
	}
	const volumesElsewhere = await manager.count(Volume, {
		id: { $in: [...volumeIds] },
		homeMachineId: { $nin: [machine.id, null] },
	});
	if (volumesElsewhere > 0) return MachineUnavailableReason.VOLUME_ELSEWHERE;
	if (!(await takesMovedVolumes(manager, params, machine.id))) {
		return MachineUnavailableReason.VOLUME_NOT_ACCEPTED;
	}
	return suppliesCapabilities(machine, capabilities)
		? null
		: MachineUnavailableReason.MISSING_FEATURE;
}

@Injectable()
export class MachineAvailabilityService {
	constructor(
		private readonly scheduling: MachineSchedulingService,
		private readonly capacity: PlacementBillingCapacityService,
		private readonly settings: SettingsService
	) {}

	async pinnedTerms(
		manager: EntityManager,
		machineId: string,
		params: GetMachineParams
	): Promise<PinnedMachineTerms> {
		const machine = await manager.findOneOrFail(Machine, { id: machineId });
		const listing = await manager.findOneOrFail(MachineListing, {
			machineId,
		});
		const card = listing.currentPriceCardId
			? await manager.findOneOrFail(MachinePriceCard, {
					id: listing.currentPriceCardId,
				})
			: null;
		const shape = requestedShape(params);
		const { wholeMachine } = params.placement;
		if (!card || !(wholeMachine || shapeFits(card, shape))) {
			return { machine, priceCardId: card?.id ?? null, terms: null };
		}
		return {
			machine,
			priceCardId: card.id,
			terms: placementPriceTerms(card, shape, await this.settings.get(), {
				wholeMachine,
				interruptible: isInterruptiblePlacement(params.placement),
				cpuClass: params.cpuClass,
			}),
		};
	}

	async reason(
		manager: EntityManager,
		params: CustomerMachineParams,
		machineId: string
	): Promise<MachineUnavailableReason> {
		const machine = await manager.findOneOrFail(Machine, { id: machineId });
		const listing = await manager.findOneOrFail(MachineListing, {
			machineId,
		});
		if (
			RETIRED_MACHINE_STATES.includes(machine.state) ||
			!machineOpenTo(machine, listing, params.customerOrganizationId)
		) {
			return MachineUnavailableReason.NOT_OFFERED;
		}
		if (
			!(await this.scheduling.machineMeetsPlacementPolicy(
				params,
				machineId,
				manager
			))
		) {
			return MachineUnavailableReason.OUTSIDE_PLACEMENT_POLICY;
		}
		if (
			machine.unschedulable ||
			machine.withdrawnAt !== null ||
			listing.trafficCapReachedAt !== null
		) {
			return MachineUnavailableReason.PAUSED;
		}
		const now = await databaseNow(manager);
		if (
			machine.state !== MachineState.READY ||
			machine.draining ||
			!machine.sessionExpiresAt ||
			machine.sessionExpiresAt <= now
		) {
			return MachineUnavailableReason.OFFLINE;
		}
		const assessment = await findCurrentMachineAssessment(manager, machineId);
		if (!assessment) return MachineUnavailableReason.NOT_QUALIFIED;
		const unmet = await unmetRequirement(manager, machine, params);
		if (unmet) return unmet;
		const { terms } = await this.pinnedTerms(manager, machineId, params);
		if (terms === null || !fitsWhenEmpty(machine, params)) {
			return MachineUnavailableReason.TOO_SMALL;
		}
		const gpuReason = await gpuUnavailableReason(manager, machine, params);
		if (gpuReason) return gpuReason;
		const eligible = await this.scheduling.eligibleMachines(
			{ ...params, snapshotRequired: false },
			manager,
			[machineId]
		);
		return eligible.length > 0
			? MachineUnavailableReason.EXPOSURE_LIMITED
			: MachineUnavailableReason.FULL;
	}

	async assertMarketplaceFunded(
		manager: EntityManager,
		params: CustomerMachineParams
	): Promise<void> {
		await this.capacity.assertFunded(
			manager,
			params.customerOrganizationId,
			MINIMUM_FUNDING_CHANGE
		);
	}

	async alternatives(
		manager: EntityManager,
		params: CustomerMachineParams,
		machineId: string
	): Promise<PlacementAlternativeDto[]> {
		const pinned = await this.pinnedTerms(manager, machineId, params);
		const ranked = await this.rankForImage(manager, {
			...params,
			excludedMachineIds: [...(params.excludedMachineIds ?? []), machineId],
			placement: {
				kind: PlacementKind.FLEXIBLE,
				locations: [],
				wholeMachine: params.placement.wholeMachine,
				interruptible: params.placement.interruptible,
				allowContainerIsolation: params.placement.allowContainerIsolation,
				minimumGpuMemoryGiB: params.placement.minimumGpuMemoryGiB,
				origin: geoPoint(pinned.machine),
				category: pinned.machine.category ?? undefined,
				minimumTier:
					pinned.machine.tier === MachineTier.PRIVATE
						? undefined
						: pinned.machine.tier,
				maxHourlyPriceMicroUsd:
					pinned.terms === null
						? undefined
						: runningHourlyPrice(pinned.terms, requestedShape(params))
								.priceMicroUsd,
			},
		});
		const admissible = await this.capacity.withinExposure(manager, ranked);
		const offered = admissible.slice(0, MACHINE_ALTERNATIVE_LIMIT);
		const machines = await manager.find(Machine, {
			id: { $in: offered.map((candidate) => candidate.machineId) },
		});
		const containerMachineIds = new Set(
			machines.filter(isolatesWithContainers).map(({ id }) => id)
		);
		return offered.map((candidate) => ({
			machineId: candidate.machineId,
			location: candidate.location,
			priceCardId: candidate.priceCardId,
			hourlyPriceMicroUsd: candidate.hourlyGrossMicroUsd.toString(),
			reliabilityBasisPoints: candidate.reliabilityBasisPoints,
			containerIsolation: containerMachineIds.has(candidate.machineId),
		}));
	}

	private async rankForImage(
		manager: EntityManager,
		params: CustomerMachineParams
	): Promise<PlacementCandidate[]> {
		const { snapshotRequired, ...unbuilt } = params;
		const ranked = await this.scheduling.rank(unbuilt, manager);
		const withoutImage = ranked
			.filter(({ locality }) => locality === PlacementLocality.REMOTE)
			.map((candidate) => candidate.machineId);
		if (!snapshotRequired || withoutImage.length === 0) return ranked;
		const builders = await this.scheduling.eligibleMachines(
			withBuilderRoom(unbuilt),
			manager,
			withoutImage
		);
		const builderIds = new Set(builders.map(({ machineId }) => machineId));
		return ranked.filter(
			({ locality, machineId }) =>
				locality !== PlacementLocality.REMOTE || builderIds.has(machineId)
		);
	}

	async priceUnavailable(
		manager: EntityManager,
		sandbox: Workload,
		error: PriceTermsUnavailableError
	): Promise<MachineUnavailableException> {
		return new MachineUnavailableException(
			error.machineId,
			error.reason,
			await this.alternatives(
				manager,
				workloadSchedulingParameters(sandbox),
				error.machineId
			)
		);
	}

	async unavailable(
		manager: EntityManager,
		params: CustomerMachineParams,
		machineId: string
	): Promise<MachineUnavailableException> {
		return new MachineUnavailableException(
			machineId,
			await this.reason(manager, params, machineId),
			await this.alternatives(manager, params, machineId)
		);
	}
}

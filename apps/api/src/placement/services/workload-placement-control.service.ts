/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { PlacementBillingAuthorizationService } from '../../billing/services/placement/placement-billing-authorization.service';
import { PlacementBillingCapacityService } from '../../billing/services/placement/placement-billing-capacity.service';
import { apiError } from '../../common/utils/error/api-error.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { geoPoint } from '../../location/utils/geo-distance.util';
import { parseLocationConstraint } from '../../location/utils/location-constraint.util';
import { Machine } from '../../machine/entities/machine.entity';
import type {
	CustomerMachineParams,
	PinnedPlacement,
} from '../../machine/types/machine-scheduling.types';
import { RETIRED_MACHINE_STATES } from '../../machine/utils/machine-lock.util';
import { isolatesWithContainers } from '../../machine/utils/machine-tenancy.util';
import type { SandboxPriceDto } from '../../marketplace/dto/sandbox-price.dto';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import type { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { MachineTier } from '../../marketplace/enums/machine-tier.enum';
import { MarketplaceErrorCode } from '../../marketplace/enums/marketplace-error-code.enum';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { PriceTermsUnavailableError } from '../../marketplace/exceptions/price-terms-unavailable.exception';
import { PlacementPriceService } from '../../marketplace/services/placement-price.service';
import { machineOpenTo } from '../../marketplace/utils/listings/listing-offer.util';
import { BackupState } from '../../volume/enums/backup-state.enum';
import type {
	MoveSandboxDto,
	StartSandboxDto,
} from '../../workload/dto/placement.dto';
import type { Workload } from '../../workload/entities/workload.entity';
import { WhenMachineUnavailable } from '../../workload/enums/when-machine-unavailable.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { PlacementErrorCode } from '../enums/placement-error-code.enum';
import { NoAvailableMachineError } from '../exceptions/no-available-machine.exception';
import { PriceAboveMaximumException } from '../exceptions/price-above-maximum.exception';
import { workloadSchedulingParameters } from '../utils/workload-scheduling.util';
import { MachineAvailabilityService } from './machine-availability.service';
import {
	MachineSchedulingService,
	type PlacementCandidate,
} from './machine-scheduling.service';
import { WorkloadPlacementService } from './workload-placement.service';

const RELOCATABLE_STATES: readonly WorkloadState[] = [
	WorkloadState.STOPPED,
	WorkloadState.ARCHIVED,
];

export type PlacementUpdate = Partial<
	Pick<
		Workload,
		| 'placementKind'
		| 'pinnedMachineId'
		| 'placementAllowsContainerIsolation'
		| 'maxHourlyPriceMicroUsd'
	>
>;

type PinnedMachineParams = CustomerMachineParams & {
	placement: PinnedPlacement;
};

function storedMaximum({
	maxHourlyPriceMicroUsd,
}: Pick<Workload, 'maxHourlyPriceMicroUsd'>): MicroUsd | undefined {
	return MicroUsd.parseNullable(maxHourlyPriceMicroUsd) ?? undefined;
}

function requestedMaximum({
	maxHourlyPriceMicroUsd,
}: Pick<MoveSandboxDto, 'maxHourlyPriceMicroUsd'>): MicroUsd | undefined {
	return maxHourlyPriceMicroUsd === undefined
		? undefined
		: MicroUsd.parse(maxHourlyPriceMicroUsd);
}

function assertWithinMaximum(
	hourly: MicroUsd,
	maximum: MicroUsd | undefined
): void {
	if (maximum !== undefined && !hourly.atMost(maximum)) {
		throw new PriceAboveMaximumException(hourly, maximum);
	}
}

@Injectable()
export class WorkloadPlacementControlService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly scheduling: MachineSchedulingService,
		private readonly capacity: PlacementBillingCapacityService,
		private readonly availability: MachineAvailabilityService,
		private readonly placements: WorkloadPlacementService,
		private readonly billingAuthorizations: PlacementBillingAuthorizationService,
		private readonly placementPrices: PlacementPriceService
	) {}

	async prepareStart(
		workload: Workload,
		input: StartSandboxDto
	): Promise<PlacementUpdate> {
		const maximum = requestedMaximum(input);
		const cap =
			maximum && workload.maxHourlyPriceMicroUsd !== null ? maximum : undefined;
		await this.assertStartAffordable(workload, cap);
		const kept: PlacementUpdate = cap
			? { maxHourlyPriceMicroUsd: cap.toString() }
			: {};
		if (
			workload.placementKind !== PlacementKind.PINNED ||
			!workload.pinnedMachineId ||
			!RELOCATABLE_STATES.includes(workload.state)
		) {
			return kept;
		}
		const machineId = workload.pinnedMachineId;
		const allowed = input.allowContainerIsolation ?? false;
		const candidate = await this.pinnedCandidate(
			this.pinnedParameters(workload, machineId, cap)
		);
		if (candidate) return kept;
		switch (input.whenMachineUnavailable) {
			case WhenMachineUnavailable.MOVE:
				return this.relocation(
					workload,
					await this.flexibleTarget(workload, allowed, maximum),
					allowed,
					maximum
				);
			case WhenMachineUnavailable.WAIT:
				if (!(await this.isRetired(machineId))) return kept;
				break;
			case WhenMachineUnavailable.FAIL:
				break;
		}
		throw await this.availability.unavailable(
			this.entityManager,
			workloadSchedulingParameters(workload),
			machineId
		);
	}

	private async isRetired(machineId: string): Promise<boolean> {
		return (
			(await this.entityManager.count(Machine, {
				id: machineId,
				state: { $in: [...RETIRED_MACHINE_STATES] },
			})) > 0
		);
	}

	async prepareMove(
		workload: Workload,
		input: MoveSandboxDto
	): Promise<PlacementUpdate> {
		if (!RELOCATABLE_STATES.includes(workload.state) || workload.pending) {
			throw new ConflictException(
				apiError(
					PlacementErrorCode.MOVE_REQUIRES_STOPPED_SANDBOX,
					'The sandbox is running. Stop the sandbox, then move it.'
				)
			);
		}
		const maximum = requestedMaximum(input);
		if (input.machineId === undefined) {
			const allowed =
				input.allowContainerIsolation ??
				(workload.placementKind === PlacementKind.FLEXIBLE &&
					workload.placementAllowsContainerIsolation);
			return this.relocation(
				workload,
				await this.flexibleTarget(workload, allowed, maximum),
				allowed,
				maximum
			);
		}
		const machine = await this.requireOffered(
			workload.organizationId,
			input.machineId
		);
		const allowed =
			input.allowContainerIsolation ?? isolatesWithContainers(machine);
		const params = this.pinnedParameters(
			workload,
			input.machineId,
			maximum,
			allowed
		);
		const candidate = await this.pinnedCandidate(params);
		if (!candidate) {
			throw await this.availability.unavailable(
				this.entityManager,
				params,
				input.machineId
			);
		}
		assertWithinMaximum(
			candidate.hourlyGrossMicroUsd,
			params.placement.maxHourlyPriceMicroUsd
		);
		return this.relocation(workload, input.machineId, allowed, maximum);
	}

	async describePrice(workload: Workload): Promise<SandboxPriceDto> {
		return this.placementPrices.describe(
			this.entityManager,
			await this.requirePrice(this.entityManager, workload.id)
		);
	}

	async repricePlacement(
		manager: EntityManager,
		workload: Workload,
		placementPrice: PlacementPrice
	): Promise<PlacementPrice> {
		const repriced = await this.repriceTerms(manager, workload, placementPrice);
		await this.billingAuthorizations.attachPrice(
			manager,
			repriced.placementId,
			repriced.id,
			await this.placements.hourlyGross(manager, repriced)
		);
		return repriced;
	}

	private async repriceTerms(
		manager: EntityManager,
		workload: Workload,
		placementPrice: PlacementPrice
	): Promise<PlacementPrice> {
		try {
			return await this.placementPrices.reprice(manager, placementPrice.id);
		} catch (error) {
			if (error instanceof PriceTermsUnavailableError) {
				throw await this.availability.priceUnavailable(
					manager,
					workload,
					error
				);
			}
			throw error;
		}
	}

	async assertStartAffordable(
		workload: Workload,
		maximum = storedMaximum(workload)
	): Promise<void> {
		const placementPrice = await this.placementPrices.current(
			this.entityManager,
			workload.id
		);
		if (!placementPrice) {
			await this.assertPlacementAdmissible(workload, maximum);
			return;
		}
		assertWithinMaximum(
			await this.placements.hourlyGross(this.entityManager, placementPrice),
			maximum
		);
		await this.capacity.assertFunded(
			this.entityManager,
			workload.organizationId,
			await this.capacity.workloadChange(
				this.entityManager,
				workload,
				placementPrice
			)
		);
	}

	private async assertPlacementAdmissible(
		workload: Workload,
		maximum: MicroUsd | undefined
	): Promise<void> {
		const stored = workloadSchedulingParameters(workload);
		const params = {
			...stored,
			placement: { ...stored.placement, maxHourlyPriceMicroUsd: maximum },
		};
		const ranked = await this.scheduling.rank(params, this.entityManager);
		if (ranked.length === 0) {
			await this.availability.assertMarketplaceFunded(
				this.entityManager,
				params
			);
			return;
		}
		const { restriction } = await this.capacity.admit(
			this.entityManager,
			params,
			ranked
		);
		if (restriction) throw restriction;
	}

	private async requirePrice(
		manager: EntityManager,
		workloadId: string
	): Promise<PlacementPrice> {
		const placementPrice = await this.placementPrices.current(
			manager,
			workloadId
		);
		if (!placementPrice) {
			throw new ConflictException({
				code: MarketplaceErrorCode.PRICE_NOT_OPEN,
				message: 'It has no open placement price',
			});
		}
		return placementPrice;
	}

	private async requireOffered(
		organizationId: string,
		machineId: string
	): Promise<Machine> {
		const listing = await this.entityManager.findOne(MachineListing, {
			machineId,
		});
		const machine = await this.entityManager.findOne(Machine, {
			id: machineId,
		});
		if (
			!listing ||
			!machine ||
			!machineOpenTo(machine, listing, organizationId)
		) {
			throw new ConflictException({
				code: MarketplaceErrorCode.MACHINE_NOT_FOUND,
				message:
					'The machine was not found, or it takes no work from your organization. Choose another machine or automatic placement.',
			});
		}
		return machine;
	}

	private pinnedParameters(
		workload: Workload,
		machineId: string,
		maximum = storedMaximum(workload),
		allowContainerIsolation = workload.placementAllowsContainerIsolation
	): PinnedMachineParams {
		const resident = workload.machineId === machineId;
		return {
			...workloadSchedulingParameters(workload),
			placement: {
				kind: PlacementKind.PINNED,
				machineId,
				wholeMachine: workload.placementWholeMachine,
				maxHourlyPriceMicroUsd: maximum,
				minimumGpuMemoryGiB: workload.placementMinimumGpuMemoryGib ?? undefined,
				interruptible: workload.placementInterruptible,
				allowContainerIsolation,
			},
			diskGiB: resident ? 0 : workload.disk,
			resident,
		};
	}

	private async pinnedCandidate(
		params: PinnedMachineParams
	): Promise<PlacementCandidate | undefined> {
		const {
			admitted: [candidate],
			restriction,
		} = await this.capacity.admit(
			this.entityManager,
			params,
			await this.scheduling.eligibleMachines(params, this.entityManager, [
				params.placement.machineId,
			])
		);
		if (restriction) throw restriction;
		return candidate;
	}

	private async flexibleTarget(
		workload: Workload,
		allowContainerIsolation: boolean,
		maximum: MicroUsd | undefined
	): Promise<string> {
		const currentMachineId = workload.pinnedMachineId ?? workload.machineId;
		const machine = currentMachineId
			? await this.entityManager.findOne(Machine, {
					id: currentMachineId,
				})
			: null;
		const cap =
			maximum ??
			(await this.currentHourlyGross(workload.id)) ??
			storedMaximum(workload);
		const params: CustomerMachineParams =
			await this.scheduling.withPlacementPolicy({
				...workloadSchedulingParameters(workload),
				excludedMachineIds: currentMachineId ? [currentMachineId] : [],
				placement: {
					kind: PlacementKind.FLEXIBLE,
					locations: workload.placementLocations.map(parseLocationConstraint),
					wholeMachine: workload.placementWholeMachine,
					interruptible: workload.placementInterruptible,
					allowContainerIsolation,
					minimumGpuMemoryGiB:
						workload.placementMinimumGpuMemoryGib ?? undefined,
					origin:
						(machine && geoPoint(machine)) ??
						geoPoint({
							latitude: workload.originLatitude,
							longitude: workload.originLongitude,
						}),
					category: machine?.category ?? undefined,
					minimumTier:
						machine && machine.tier !== MachineTier.PRIVATE
							? machine.tier
							: undefined,
					maxHourlyPriceMicroUsd: cap,
				},
			});
		const ranked = await this.scheduling.rank(params, this.entityManager);
		const {
			admitted: [target],
			restriction,
		} = await this.capacity.admit(this.entityManager, params, ranked);
		if (restriction) throw restriction;
		if (!target) throw new NoAvailableMachineError(params);
		return target.machineId;
	}

	async currentHourlyGross(workloadId: string): Promise<MicroUsd | undefined> {
		const placementPrice = await this.placementPrices.current(
			this.entityManager,
			workloadId
		);
		return placementPrice
			? this.placements.hourlyGross(this.entityManager, placementPrice)
			: undefined;
	}

	private relocation(
		workload: Workload,
		machineId: string,
		allowContainerIsolation: boolean,
		maximum: MicroUsd | undefined
	): PlacementUpdate {
		if (
			workload.backupState !== BackupState.COMPLETED &&
			workload.machineId !== machineId
		) {
			throw new ConflictException(
				apiError(
					PlacementErrorCode.MOVE_REQUIRES_BACKUP,
					'The sandbox has no completed backup yet. Wait for its backup to finish, then move it.'
				)
			);
		}
		return {
			placementKind: PlacementKind.PINNED,
			pinnedMachineId: machineId,
			placementAllowsContainerIsolation: allowContainerIsolation,
			...(maximum && { maxHourlyPriceMicroUsd: maximum.toString() }),
		};
	}
}

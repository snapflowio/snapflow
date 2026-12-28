/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	HttpException,
	Injectable,
	Logger,
	type LogLevel,
} from '@nestjs/common';
import { BillingRestrictedException } from '../../../billing/exceptions/billing-restricted.exception';
import { PlacementBillingCapacityService } from '../../../billing/services/placement/placement-billing-capacity.service';
import type { MicroUsd } from '../../../common/values/micro-usd.value';
import type { Machine } from '../../../machine/entities/machine.entity';
import type {
	CustomerMachineParams,
	MachineComputeShape,
} from '../../../machine/types/machine-scheduling.types';
import { lockMachinesForUpdate } from '../../../machine/utils/machine-lock.util';
import { MachineListing } from '../../../marketplace/entities/machine-listing.entity';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { UnmetDemandService } from '../../../marketplace/services/unmet-demand.service';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { PriceAboveMaximumException } from '../../../placement/exceptions/price-above-maximum.exception';
import { MachineAvailabilityService } from '../../../placement/services/machine-availability.service';
import {
	MachineSchedulingService,
	type PlacementCandidate,
} from '../../../placement/services/machine-scheduling.service';
import { PlacementQuoteService } from '../../../placement/services/placement-quote.service';
import type { PlacementLocality } from '../../enums/placement-locality.enum';
import { WorkloadPlacementErrorCode } from '../../enums/workload-placement-error-code.enum';
import { InterruptiblePreemptionService } from './interruptible-preemption.service';

const RESERVATION_REJECTION = {
	MACHINE_MISSING: 'machine_missing',
	INELIGIBLE: 'ineligible',
	LISTING_MISSING: 'listing_missing',
	CAPACITY: 'capacity',
	PRICE_ABOVE_MAXIMUM: 'price_above_maximum',
} as const;
type ReservationRejection =
	(typeof RESERVATION_REJECTION)[keyof typeof RESERVATION_REJECTION];

type ReservationRejectionLogLevel = Extract<LogLevel, 'debug' | 'warn'>;

interface ReservationAttemptOptions {
	expectedPriceCardId?: string;
	rejectionLogLevel?: ReservationRejectionLogLevel;
	rejectPriceAboveMaximum?: boolean;
}

export interface ReservedMachine {
	machine: Machine;
	locality: PlacementLocality;
	wholeMachineShape: MachineComputeShape | null;
}

export interface VersionReplacement {
	replicas: number;
	replacedWorkloadIds: readonly string[];
}

class ReservationRejectedError extends Error {
	constructor(
		readonly reason: ReservationRejection,
		readonly restriction: BillingRestrictedException | null = null
	) {
		super(`Machine reservation rejected: ${reason}`);
	}
}

class PriceChangedError extends Error {
	constructor(readonly candidate: PlacementCandidate) {
		super(`Machine ${candidate.machineId} changed its price card`);
	}
}

class PriceAboveMaximumError extends Error {
	constructor(
		readonly candidate: PlacementCandidate,
		readonly maximum: MicroUsd
	) {
		super(`Machine ${candidate.machineId} costs more than the maximum price`);
	}
}

@Injectable()
export class MachineReservationService {
	private readonly logger = new Logger(MachineReservationService.name);

	constructor(
		private readonly machines: MachineSchedulingService,
		private readonly capacity: PlacementBillingCapacityService,
		private readonly availability: MachineAvailabilityService,
		private readonly quotes: PlacementQuoteService,
		private readonly unmetDemand: UnmetDemandService,
		private readonly preemption: InterruptiblePreemptionService
	) {}

	async reserve(
		manager: EntityManager,
		unresolved: CustomerMachineParams,
		coLockedMachineIds: readonly string[] = [],
		expectedPriceCardId?: string
	): Promise<ReservedMachine> {
		const params = await this.machines.withPlacementPolicy(unresolved, manager);
		if (params.placement.kind === PlacementKind.PINNED) {
			return this.reservePinned(
				manager,
				params,
				params.placement.machineId,
				coLockedMachineIds,
				expectedPriceCardId
			);
		}
		return this.reserveAvailable(manager, params, coLockedMachineIds);
	}

	async reserveAvailable(
		manager: EntityManager,
		unresolved: CustomerMachineParams,
		coLockedMachineIds: readonly string[] = []
	): Promise<ReservedMachine> {
		const params = await this.machines.withPlacementPolicy(unresolved, manager);
		let restriction: BillingRestrictedException | null = null;
		for (const gpuType of gpuTypePreferences(params)) {
			const preference = { ...params, gpuType };
			const ranked = await this.machines.rank(preference, manager);
			const admission = await this.capacity.admit(manager, preference, ranked);
			restriction ??= admission.restriction;
			for (const candidate of admission.admitted) {
				const outcome = await this.attempt(
					manager,
					candidate.machineId,
					preference,
					coLockedMachineIds
				);
				if (!(outcome instanceof ReservationRejectedError)) return outcome;
				restriction ??= outcome.restriction;
			}
		}
		if (restriction) throw restriction;
		await this.availability.assertMarketplaceFunded(manager, params);
		this.unmetDemand.record(params);
		throw new NoAvailableMachineError(params);
	}

	async assertReplaceable(
		manager: EntityManager,
		unresolved: CustomerMachineParams,
		{ replicas, replacedWorkloadIds }: VersionReplacement
	): Promise<string> {
		const params = await this.machines.withPlacementPolicy(unresolved, manager);
		const load = {
			...params,
			replicas,
			releasedWorkloadIds: replacedWorkloadIds,
		};
		const {
			admitted: [target],
			restriction,
		} = await this.capacity.admit(
			manager,
			load,
			await this.machines.rank(load, manager)
		);
		if (target) return target.machineId;
		if (restriction) throw restriction;
		await this.availability.assertMarketplaceFunded(manager, load);
		if (params.placement.kind === PlacementKind.PINNED) {
			throw await this.availability.unavailable(
				manager,
				load,
				params.placement.machineId
			);
		}
		throw new NoAvailableMachineError(params);
	}

	async reserveSpecific(
		manager: EntityManager,
		machineId: string,
		params: CustomerMachineParams,
		coLockedMachineIds: readonly string[] = [],
		rejectionLogLevel: ReservationRejectionLogLevel = 'debug'
	): Promise<ReservedMachine | null> {
		const outcome = await this.attempt(
			manager,
			machineId,
			params,
			coLockedMachineIds,
			{ rejectionLogLevel }
		);
		if (!(outcome instanceof ReservationRejectedError)) return outcome;
		if (outcome.restriction) throw outcome.restriction;
		return null;
	}

	private logRejection(
		level: ReservationRejectionLogLevel,
		machineId: string,
		reason: ReservationRejection
	): void {
		this.logger[level](
			`Machine ${machineId} rejected for reservation: ${reason}`
		);
	}

	private async reservePinned(
		manager: EntityManager,
		params: CustomerMachineParams,
		machineId: string,
		coLockedMachineIds: readonly string[],
		expectedPriceCardId: string | undefined
	): Promise<ReservedMachine> {
		const attempt = (attempted: CustomerMachineParams) =>
			this.attempt(manager, machineId, attempted, coLockedMachineIds, {
				expectedPriceCardId,
				rejectPriceAboveMaximum: false,
			});
		try {
			const outcome = await attempt(params);
			if (!(outcome instanceof ReservationRejectedError)) return outcome;
			if (outcome.restriction) throw outcome.restriction;
			if (params.snapshotRequired) {
				const unbuilt = await attempt({ ...params, snapshotRequired: false });
				if (!(unbuilt instanceof ReservationRejectedError)) {
					throw new NoAvailableMachineError(params);
				}
				if (unbuilt.restriction) throw unbuilt.restriction;
			}
		} catch (error) {
			if (error instanceof PriceAboveMaximumError) {
				throw new PriceAboveMaximumException(
					error.candidate.hourlyGrossMicroUsd,
					error.maximum
				);
			}
			if (!(error instanceof PriceChangedError)) throw error;
			throw new ConflictException({
				code: WorkloadPlacementErrorCode.PRICE_CHANGED,
				message: 'The machine price changed since it was quoted',
				quote: await this.quotes.quoteCandidate(
					manager,
					params,
					error.candidate,
					1
				),
			});
		}
		await this.availability.assertMarketplaceFunded(manager, params);
		throw await this.availability.unavailable(manager, params, machineId);
	}

	private async attempt(
		manager: EntityManager,
		machineId: string,
		params: CustomerMachineParams,
		coLockedMachineIds: readonly string[],
		{
			expectedPriceCardId,
			rejectionLogLevel = 'debug',
			rejectPriceAboveMaximum = true,
		}: ReservationAttemptOptions = {}
	): Promise<ReservedMachine | ReservationRejectedError> {
		if (!manager.isInTransaction()) {
			throw new Error(
				'A Machine reservation must run inside the transaction that uses it'
			);
		}
		try {
			return await manager.transactional(
				(savepoint) =>
					this.lockQualifiedMachine(
						savepoint,
						machineId,
						params,
						coLockedMachineIds,
						expectedPriceCardId
					),
				{ propagation: TransactionPropagation.NESTED, clear: true }
			);
		} catch (error) {
			const rejection =
				rejectPriceAboveMaximum && error instanceof PriceAboveMaximumError
					? new ReservationRejectedError(
							RESERVATION_REJECTION.PRICE_ABOVE_MAXIMUM
						)
					: error;
			if (!(rejection instanceof ReservationRejectedError)) throw rejection;
			this.logRejection(rejectionLogLevel, machineId, rejection.reason);
			return rejection;
		}
	}

	private async lockQualifiedMachine(
		manager: EntityManager,
		machineId: string,
		params: CustomerMachineParams,
		coLockedMachineIds: readonly string[],
		expectedPriceCardId: string | undefined
	): Promise<ReservedMachine> {
		const locked = await lockMachinesForUpdate(manager, [
			machineId,
			...coLockedMachineIds,
		]);
		const machine = locked.find(({ id }) => id === machineId);
		if (!machine) {
			throw new ReservationRejectedError(RESERVATION_REJECTION.MACHINE_MISSING);
		}
		const listing = await manager.findOne(
			MachineListing,
			{ machineId: machineId },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		if (!listing) {
			throw new ReservationRejectedError(RESERVATION_REJECTION.LISTING_MISSING);
		}
		const [candidate] = await this.machines.eligibleMachines(params, manager, [
			machineId,
		]);
		if (!candidate) {
			throw new ReservationRejectedError(RESERVATION_REJECTION.INELIGIBLE);
		}
		if (
			expectedPriceCardId !== undefined &&
			candidate.priceCardId !== expectedPriceCardId
		) {
			throw new PriceChangedError(candidate);
		}
		const maximum = params.placement.maxHourlyPriceMicroUsd;
		if (
			maximum !== undefined &&
			!candidate.hourlyGrossMicroUsd.atMost(maximum)
		) {
			throw new PriceAboveMaximumError(candidate, maximum);
		}
		try {
			await this.capacity.assertCandidateAdmissible(
				manager,
				params,
				machine,
				candidate
			);
		} catch (error) {
			if (!(error instanceof HttpException)) throw error;
			throw new ReservationRejectedError(
				RESERVATION_REJECTION.CAPACITY,
				error instanceof BillingRestrictedException ? error : null
			);
		}
		if (!(await this.preemption.makeRoom(manager, machineId, params))) {
			throw new ReservationRejectedError(RESERVATION_REJECTION.CAPACITY);
		}
		return {
			machine,
			locality: candidate.locality,
			wholeMachineShape: candidate.wholeMachineShape,
		};
	}
}

function gpuTypePreferences(
	params: CustomerMachineParams
): CustomerMachineParams['gpuType'][] {
	return params.gpu > 0 && Array.isArray(params.gpuType)
		? params.gpuType
		: [params.gpuType];
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { storedPriceTerms } from '../../billing/queries/placement-price.query';
import { PlacementBillingAuthorizationService } from '../../billing/services/placement/placement-billing-authorization.service';
import { lockParticipants } from '../../billing/utils/placement/placement-admission.util';
import { priceShape } from '../../billing/utils/placement-pricing.util';
import { SANDBOX_PLACEMENT_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { lockRowsForNoKeyUpdate } from '../../infra/database/utils/row-lock.util';
import { Machine } from '../../machine/entities/machine.entity';
import { lockMachinesForUpdate } from '../../machine/utils/machine-lock.util';
import { hypervisorAvailable } from '../../machine/utils/machine-tenancy.util';
import type { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { PriceEndReason } from '../../marketplace/enums/price-end-reason.enum';
import { PriceTermsUnavailableError } from '../../marketplace/exceptions/price-terms-unavailable.exception';
import { findCurrentMachineAssessment } from '../../marketplace/queries/machine-assessment.query';
import { PlacementPriceService } from '../../marketplace/services/placement-price.service';
import { runningHourlyPrice } from '../../marketplace/utils/pricing/pricing.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import type { PlacementLocality } from '../../workload/enums/placement-locality.enum';
import { PlacementErrorCode } from '../enums/placement-error-code.enum';
import { MAXIMUM_ASSIGNMENT_GENERATION_SQL } from '../queries/workload-placement.query';
import { placementMachineId } from '../utils/placement-assignment.util';
import {
	placementReleaseReason,
	priceEndReason,
} from '../utils/placement-release.util';
import { MachineAvailabilityService } from './machine-availability.service';

export interface SynchronizePlacementOptions {
	replacePlacement?: boolean;
	renewBillingAuthorization?: boolean;
	revisedMachineIds?: readonly string[];
	locality?: PlacementLocality;
	priceEndReason?: PriceEndReason;
	restoreFromBackup?: string;
}

interface PlacementRelease {
	assignedMachineId: string | null;
	restored: boolean;
	priceEndReason?: PriceEndReason;
	observedAt: Date;
}

interface PlacementOpening {
	assignedMachineId: string;
	locality?: PlacementLocality;
	restoreFromBackup?: string;
	observedAt: Date;
}

@Injectable()
export class WorkloadPlacementService {
	constructor(
		private readonly billingAuthorizations: PlacementBillingAuthorizationService,
		private readonly placementPrices: PlacementPriceService,
		private readonly availability: MachineAvailabilityService
	) {}

	async lockPlacement(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			workloadId,
			SANDBOX_PLACEMENT_LOCK_NAMESPACE
		);
	}

	async synchronizeAssignment(
		manager: EntityManager,
		workload: Workload,
		options: SynchronizePlacementOptions = {}
	): Promise<WorkloadPlacement | null> {
		const assignedMachineId = placementMachineId(workload);
		await this.lockPlacement(manager, workload.id);
		const machines = await lockMachinesForUpdate(manager, [
			...(assignedMachineId ? [assignedMachineId] : []),
			...(options.revisedMachineIds ?? []),
		]);
		const machine = machines.find(({ id }) => id === assignedMachineId) ?? null;
		const current = await this.lockActivePlacement(manager, workload.id);
		if (
			current?.machineId === assignedMachineId &&
			!options.replacePlacement &&
			!options.restoreFromBackup
		) {
			if (options.renewBillingAuthorization && machine) {
				await this.billingAuthorizations.renew(
					manager,
					current,
					workload,
					machine
				);
			}
			return current;
		}
		if (!current && !assignedMachineId) return null;
		const observedAt = await databaseNow(manager);
		if (current) {
			await this.releaseCurrent(manager, workload, current, machine, {
				assignedMachineId,
				restored: options.restoreFromBackup !== undefined,
				priceEndReason: options.priceEndReason,
				observedAt,
			});
		}
		if (!assignedMachineId) return null;
		return this.openNext(manager, workload, machine, {
			assignedMachineId,
			locality: options.locality,
			restoreFromBackup: options.restoreFromBackup,
			observedAt,
		});
	}

	private async releaseCurrent(
		manager: EntityManager,
		workload: Workload,
		current: WorkloadPlacement,
		machine: Machine | null,
		release: PlacementRelease
	): Promise<void> {
		if (machine) await lockParticipants(manager, workload, machine);
		const releaseReason = placementReleaseReason(
			workload.state,
			current.machineId,
			release.assignedMachineId,
			release.restored
		);
		current.releasedAt = release.observedAt;
		current.releaseReason = releaseReason;
		await this.billingAuthorizations.release(manager, current.id);
		await this.endPrice(
			manager,
			workload.id,
			release.priceEndReason ?? priceEndReason(releaseReason)
		);
		if (release.assignedMachineId) {
			await manager.flush();
		}
	}

	private async openNext(
		manager: EntityManager,
		workload: Workload,
		machine: Machine | null,
		next: PlacementOpening
	): Promise<WorkloadPlacement> {
		const assessment = await findCurrentMachineAssessment(
			manager,
			next.assignedMachineId
		);
		if (!machine || !assessment || !hypervisorAvailable(machine)) {
			throw new ConflictException(
				apiError(
					PlacementErrorCode.MACHINE_NOT_QUALIFIED,
					'The assigned machine is no longer qualified to run anything. Try again to use another machine.'
				)
			);
		}
		const generationRows = await manager.execute<{ maximum: string }[]>(
			MAXIMUM_ASSIGNMENT_GENERATION_SQL,
			[workload.id]
		);
		const placement = manager.create(WorkloadPlacement, {
			id: randomUUID(),
			workloadId: workload.id,
			machineId: next.assignedMachineId,
			assignmentGeneration:
				Number.parseInt(generationRows[0]?.maximum ?? '0', 10) + 1,
			fencingToken: randomUUID(),
			placementKind: workload.placementKind,
			machineCountry: machine.country,
			locality: next.locality ?? null,
			restoreFromBackup: next.restoreFromBackup ?? null,
			placedAt: next.observedAt,
			releasedAt: null,
			releaseReason: null,
		});
		manager.persist(placement);
		await manager.flush();
		const placementPrice = await this.openPrice(
			manager,
			workload,
			placement,
			machine
		);
		await this.billingAuthorizations.authorize(
			manager,
			placement,
			workload,
			machine,
			placementPrice,
			next.observedAt
		);
		return placement;
	}

	private async openPrice(
		manager: EntityManager,
		workload: Workload,
		placement: WorkloadPlacement,
		machine: Machine
	): Promise<PlacementPrice> {
		try {
			return await this.placementPrices.open(manager, {
				workload,
				placement,
				machine,
			});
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

	async hourlyGross(
		manager: EntityManager,
		placementPrice: PlacementPrice
	): Promise<MicroUsd> {
		return runningHourlyPrice(
			await storedPriceTerms(manager, placementPrice),
			priceShape(placementPrice)
		).priceMicroUsd;
	}

	private async endPrice(
		manager: EntityManager,
		workloadId: string,
		reason: PriceEndReason
	): Promise<void> {
		const placementPrice = await this.placementPrices.current(
			manager,
			workloadId
		);
		if (placementPrice)
			await this.placementPrices.end(manager, placementPrice.id, reason);
	}

	private async lockActivePlacement(
		manager: EntityManager,
		workloadId: string
	): Promise<WorkloadPlacement | null> {
		const active = { workloadId, releasedAt: null };
		const planned = await manager.findOne(WorkloadPlacement, active, {
			fields: ['id'],
			disableIdentityMap: true,
		});
		const [current = null] = await lockRowsForNoKeyUpdate(
			manager,
			WorkloadPlacement,
			planned ? [planned.id] : [],
			active
		);
		return current;
	}
}

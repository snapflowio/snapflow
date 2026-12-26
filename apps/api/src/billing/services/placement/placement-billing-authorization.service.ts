/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import type { MicroUsd } from '../../../common/values/micro-usd.value';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import type { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';
import { runningHourlyPrice } from '../../../marketplace/utils/pricing/pricing.util';
import { RESERVING_START_STATES } from '../../../workload/constants/workload-state-machine.constants';
import type { Workload } from '../../../workload/entities/workload.entity';
import type { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import {
	BillingAdmissionErrorCode,
	PLACEMENT_AUTHORIZATION_CREATED_BY,
} from '../../constants/billing-admission.constants';
import { PlacementBillingAuthorization } from '../../entities/placement-billing-authorization.entity';
import {
	pricedPlacement,
	storedPriceTerms,
} from '../../queries/placement-price.query';
import {
	findActiveAuthorization,
	lockParticipants,
} from '../../utils/placement/placement-admission.util';
import { priceShape } from '../../utils/placement-pricing.util';
import { PlacementBillingCapacityService } from './placement-billing-capacity.service';

@Injectable()
export class PlacementBillingAuthorizationService {
	constructor(private readonly capacity: PlacementBillingCapacityService) {}

	async authorize(
		manager: EntityManager,
		placement: WorkloadPlacement,
		sandbox: Workload,
		machine: Machine,
		placementPrice: PlacementPrice,
		now: Date
	): Promise<PlacementBillingAuthorization> {
		const hostOrganizationId = await lockParticipants(
			manager,
			sandbox,
			machine
		);
		if (sandbox.desiredState === WorkloadDesiredState.STARTED) {
			await this.capacity.assertAdmissible(manager, {
				customerOrganizationId: sandbox.organizationId,
				machine,
				change: await this.capacity.workloadChange(
					manager,
					sandbox,
					placementPrice
				),
				assessmentLock: LockMode.PESSIMISTIC_WRITE,
			});
		}
		const hourly = runningHourlyPrice(
			await storedPriceTerms(manager, placementPrice),
			priceShape(placementPrice)
		).priceMicroUsd;
		const authorization = manager.create(PlacementBillingAuthorization, {
			placementId: placement.id,
			workloadId: sandbox.id,
			assignmentGeneration: placement.assignmentGeneration,
			customerOrganizationId: sandbox.organizationId,
			hostOrganizationId,
			placementPriceId: placementPrice.id,
			estimatedHourlyMicroUsd: hourly.toString(),
			createdBy: PLACEMENT_AUTHORIZATION_CREATED_BY,
			createdAt: now,
			releasedAt: null,
		});
		manager.persist(authorization);
		return authorization;
	}

	async renew(
		manager: EntityManager,
		placement: WorkloadPlacement,
		sandbox: Workload,
		machine: Machine
	): Promise<PlacementBillingAuthorization> {
		await lockParticipants(manager, sandbox, machine);
		const authorization = await manager.findOne(
			PlacementBillingAuthorization,
			{ placementId: placement.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!authorization || authorization.releasedAt) {
			throw new ConflictException({
				code: BillingAdmissionErrorCode.BILLING_AUTHORIZATION_REQUIRED,
				placementId: placement.id,
			});
		}
		const { placementPrice } = await pricedPlacement(
			manager,
			authorization.placementPriceId
		);
		const change = await this.capacity.workloadChange(
			manager,
			sandbox,
			placementPrice
		);
		if (RESERVING_START_STATES.includes(sandbox.state)) {
			await this.capacity.assertFunded(manager, sandbox.organizationId, change);
			return authorization;
		}
		await this.capacity.assertAdmissible(manager, {
			customerOrganizationId: sandbox.organizationId,
			machine,
			change,
			assessmentLock: LockMode.PESSIMISTIC_READ,
		});
		return authorization;
	}

	async attachPrice(
		manager: EntityManager,
		placementId: string,
		placementPriceId: string,
		estimatedHourlyMicroUsd: MicroUsd
	): Promise<void> {
		const authorization = await findActiveAuthorization(manager, placementId);
		if (!authorization) {
			throw new ConflictException({
				code: BillingAdmissionErrorCode.BILLING_AUTHORIZATION_REQUIRED,
				placementId,
			});
		}
		authorization.placementPriceId = placementPriceId;
		authorization.estimatedHourlyMicroUsd = estimatedHourlyMicroUsd.toString();
	}

	async release(manager: EntityManager, placementId: string): Promise<void> {
		const authorization = await findActiveAuthorization(manager, placementId);
		if (!authorization) return;
		authorization.releasedAt = await databaseNow(manager);
	}
}

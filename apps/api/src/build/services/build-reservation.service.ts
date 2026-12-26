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
import { Deployment } from '../../deployment/entities/deployment.entity';
import { placementFailure } from '../../environment/utils/placement-failure.util';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import {
	isCapacityError,
	isMachineOfflineError,
} from '../../placement/utils/capacity-error.util';
import type { PlacementRequestDto } from '../../workload/dto/placement.dto';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadMode } from '../../workload/enums/workload-mode.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WorkloadImageCreateService } from '../../workload/services/lifecycle/workload-image-create.service';
import { WorkloadLifecycleService } from '../../workload/services/lifecycle/workload-lifecycle.service';
import {
	BUILD_WORKLOAD_ATTRIBUTES,
	type BUILDER_RESOURCES,
} from '../constants/build.constants';
import { BUILD_ERRORS } from '../exceptions/build.exception';
import type { ServiceBuildRequest } from '../types/service-build.types';

type BuilderResources = Readonly<
	Record<keyof typeof BUILDER_RESOURCES, number>
>;

export interface BuildReservationRequest
	extends Pick<ServiceBuildRequest, 'service' | 'placement'> {
	image: string;
	deploymentId: string | null;
	resources: BuilderResources;
}

function uninterrupted(placement: PlacementRequestDto): PlacementRequestDto {
	return placement.kind === PlacementKind.FLEXIBLE
		? { ...placement, interruptible: false }
		: placement;
}

@Injectable()
export class BuildReservationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly creates: WorkloadImageCreateService,
		private readonly lifecycle: WorkloadLifecycleService
	) {}

	async reserve(
		manager: EntityManager,
		{
			service,
			placement,
			image,
			deploymentId,
			resources,
		}: BuildReservationRequest
	) {
		const apiKeyId = await this.apiKeyOf(manager, deploymentId);
		const workload = await this.creates
			.create({
				definition: {
					ownerKind: WorkloadOwnerKind.BUILD,
					ownerId: service.id,
					organizationId: service.organizationId,
					mode: WorkloadMode.STANDARD,
				},
				image: { snapshot: null, ref: image },
				resources,
				placement: uninterrupted(placement),
				waitForPlacement: false,
				capacityOnly: true,
				prepare: (reserved) => {
					reserved.deploymentId = deploymentId;
					reserved.apiKeyId = apiKeyId;
				},
				manager,
				attributes: BUILD_WORKLOAD_ATTRIBUTES,
			})
			.catch((error: unknown) => {
				throw isCapacityError(error) || isMachineOfflineError(error)
					? error
					: placementFailure(error, { request: placement });
			});
		const { machineId, assignmentGeneration } = await manager.findOneOrFail(
			WorkloadPlacement,
			{ workloadId: workload.id, releasedAt: null }
		);
		return {
			workloadId: workload.id,
			machineId,
			reservation: {
				assignmentGeneration,
				resources: {
					cpuQuota: resources.cpu,
					memoryQuota: resources.memory,
					storageQuota: resources.disk,
					gpuQuota: resources.gpu,
				},
			},
		};
	}

	private async apiKeyOf(
		manager: EntityManager,
		deploymentId: string | null
	): Promise<string | null> {
		if (!deploymentId) return null;
		const deployment = await manager.findOne(Deployment, { id: deploymentId });
		return deployment?.apiKeyId ?? null;
	}

	async assertHeld(workloadId: string): Promise<void> {
		const held = await this.entityManager.fork().count(Workload, {
			id: workloadId,
			state: WorkloadState.STARTED,
			desiredState: WorkloadDesiredState.STARTED,
		});
		if (held === 0) throw BUILD_ERRORS.reservationEnded();
	}

	async release(workloadId: string): Promise<void> {
		const workload = await this.entityManager.fork().findOne(Workload, {
			id: workloadId,
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
		});
		if (workload) await this.lifecycle.destroy(workload);
	}
}

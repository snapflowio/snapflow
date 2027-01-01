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
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { WorkInterruptedError } from '../../../common/exceptions/work-interrupted.exception';
import { Environment } from '../../../environment/entities/environment.entity';
import { serviceMachine } from '../../../environment/queries/environment-machine.query';
import {
	pinned,
	placementOn,
} from '../../../environment/utils/environment-placement.util';
import { lockRowIdsForNoKeyUpdate } from '../../../infra/database/utils/row-lock.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineListing } from '../../../marketplace/entities/machine-listing.entity';
import { machineOpenTo } from '../../../marketplace/utils/listings/listing-offer.util';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { isInterruptiblePlacement } from '../../../placement/utils/workload-placement.util';
import type { PlacementRequestDto } from '../../../workload/dto/placement.dto';
import { SERVICE_ROLLOUT_TAKEN_OVER_REASON } from '../../constants/service.constants';
import { Service } from '../../entities/service.entity';
import { ServiceRollout } from '../../entities/service-rollout.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import { rentedPlacement } from '../../utils/service-rental.util';

export interface ServicePlacement {
	target: DeployTarget;
	request: PlacementRequestDto;
	machineId: string | null;
}

export type ReplicaPlacement = Pick<ServicePlacement, 'request'>;

@Injectable()
export class ServicePlacementService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly resolver: WorkloadPlacementResolverService,
		private readonly scheduling: MachineSchedulingService
	) {}

	async resolve(service: Pick<Service, 'id'>): Promise<ServicePlacement> {
		return this.toward(
			service,
			await this.usableMachine(this.entityManager.fork(), service.id)
		);
	}

	async toward(
		{ id }: Pick<Service, 'id'>,
		machineId: string | null
	): Promise<ServicePlacement> {
		const manager = this.entityManager.fork();
		const service = await manager.findOneOrFail(Service, { id });
		const { environmentId, deployTargetOverride, placementOverride } = service;
		const environment = await manager.findOneOrFail(Environment, {
			id: environmentId,
		});
		const preferences =
			(deployTargetOverride && placementOverride) ?? environment.placement;
		return {
			target: deployTargetOverride ?? environment.deployTarget,
			request: placementOn(
				machineId,
				deployTargetOverride ? service : environment,
				preferences
			),
			machineId,
		};
	}

	async assertGpuReachable(
		service: Service,
		{ request }: ServicePlacement,
		resources: ServiceRelease['resources']
	): Promise<void> {
		const { gpu, gpuType } = resources;
		if (gpu <= 0) return;
		const { request: placement } = await this.resolver.resolvePlacement(
			service.organizationId,
			rentedPlacement(request, resources),
			undefined
		);
		const unreachable = await this.scheduling.gpuCanNeverBeMet({
			customerOrganizationId: service.organizationId,
			placement,
			gpu,
			gpuType,
		});
		if (unreachable) {
			throw SERVICE_ERRORS.gpuUnavailable(
				gpu,
				gpuType,
				isInterruptiblePlacement(placement)
			);
		}
	}

	async settle(
		service: Service,
		placement: ServicePlacement,
		{ id, holder }: Pick<ServiceRollout, 'id' | 'holder'>,
		chosenMachineId: string
	): Promise<ServicePlacement> {
		const machineId = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const current = await this.lockMachine(manager, service);
				if (current) return current;
				const recorded = await manager.nativeUpdate(
					ServiceRollout,
					{ id, holder },
					{ machineId: chosenMachineId }
				);
				if (recorded === 0) {
					throw new WorkInterruptedError(SERVICE_ROLLOUT_TAKEN_OVER_REASON);
				}
				return chosenMachineId;
			});
		return {
			...placement,
			request: pinned(machineId, placement.request),
			machineId,
		};
	}

	async lockMachine(
		manager: EntityManager,
		{ id }: Pick<Service, 'id'>
	): Promise<string | null> {
		const { environmentId, deployTargetOverride } = await manager.findOneOrFail(
			Service,
			{ id },
			{ refresh: true }
		);
		await (deployTargetOverride
			? lockRowIdsForNoKeyUpdate(manager, Service, [id])
			: lockRowIdsForNoKeyUpdate(manager, Environment, [environmentId]));
		return this.usableMachine(manager, id);
	}

	private async usableMachine(
		manager: EntityManager,
		serviceId: string
	): Promise<string | null> {
		const machineId = await serviceMachine(manager, serviceId);
		if (!machineId) return null;
		const { organizationId, environmentId, deployTargetOverride } =
			await manager.findOneOrFail(Service, { id: serviceId });
		const { deployTarget } = await manager.findOneOrFail(Environment, {
			id: environmentId,
		});
		if ((deployTargetOverride ?? deployTarget) === DeployTarget.MACHINE) {
			return machineId;
		}
		const machine = await manager.findOneOrFail(Machine, { id: machineId });
		const listing = await manager.findOne(MachineListing, { machineId });
		return machineOpenTo(machine, listing, organizationId) ? machineId : null;
	}
}

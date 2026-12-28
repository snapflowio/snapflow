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
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import type { DeploymentOrigin } from '../../deployment/services/deployment-queue.service';
import type { ProjectScope } from '../../organization/utils/project-scope.util';
import { SERVICE_DEPLOYMENT_TITLES } from '../../service/constants/service.constants';
import { Service } from '../../service/entities/service.entity';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { Environment } from '../entities/environment.entity';
import { EnvironmentService } from './environment.service';

@Injectable()
export class EnvironmentRelocationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly environments: EnvironmentService,
		private readonly actions: ServiceActionService
	) {}

	relocate(
		organizationId: string,
		environmentId: string,
		machineId: string | null,
		scope: ProjectScope,
		origin: DeploymentOrigin
	): Promise<Environment> {
		return this.entityManager.transactional(async (manager) => {
			const environment = await this.environments.relocate(
				manager,
				organizationId,
				environmentId,
				machineId,
				scope
			);
			const services = await manager.find(Service, {
				organizationId,
				environmentId: environment.id,
				deployTargetOverride: null,
			});
			const running = await manager.find(
				Workload,
				{
					ownerKind: WorkloadOwnerKind.SERVICE,
					ownerId: { $in: services.map(({ id }) => id) },
					desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				},
				{ fields: ['ownerId'] }
			);
			const deployed = new Set(running.map(({ ownerId }) => ownerId));
			for (const service of services.filter(({ id }) => deployed.has(id))) {
				await this.actions.enqueueFor(
					manager,
					service,
					DeploymentKind.RELOCATE,
					{ title: SERVICE_DEPLOYMENT_TITLES.RELOCATE },
					origin
				);
			}
			return environment;
		});
	}
}

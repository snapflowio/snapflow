/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { DeploymentHandler } from '../../deployment/decorators/deployment-handler.decorator';
import type {
	DeploymentHandlerTarget,
	DeploymentStepContext,
	DeploymentStepHandler,
} from '../../deployment/types/deployment-handler.types';
import type { Service } from '../../service/entities/service.entity';
import { ServiceDeletionService } from '../../service/services/actions/service-deletion.service';
import { ServicePortService } from '../../service/services/configuration/service-port.service';
import { ServiceDeploymentService } from '../../service/services/rollout/service-deployment.service';
import { COMPOSE_LOG } from '../constants/compose.constants';
import { ComposeNotFoundException } from '../exceptions/compose-not-found.exception';
import { withImageDefaults } from '../utils/compose-image.util';
import { declaredPorts } from '../utils/compose-port.util';
import { ComposeService } from './compose.service';
import { ComposeProjectStore } from './compose-project-store.service';
import { ComposeReleaseService } from './compose-release.service';

@Injectable()
@DeploymentHandler()
export class ComposeDeploymentHandler implements DeploymentStepHandler {
	readonly targets: readonly DeploymentHandlerTarget[] = [
		{
			ownerKind: DeploymentOwnerKind.SERVICE,
			serviceKind: ServiceKind.COMPOSE,
		},
	];

	constructor(
		private readonly entityManager: EntityManager,
		private readonly projects: ComposeService,
		private readonly releases: ComposeReleaseService,
		private readonly store: ComposeProjectStore,
		private readonly deployments: ServiceDeploymentService,
		private readonly ports: ServicePortService,
		private readonly deletions: ServiceDeletionService
	) {}

	run(context: DeploymentStepContext): Promise<void> {
		return RequestContext.create(this.entityManager, () =>
			this.deploy(context)
		);
	}

	assertRestorable(config: string): void {
		this.deployments.assertRestorable(config);
	}

	private async deploy(context: DeploymentStepContext): Promise<void> {
		const { deployment } = context;
		if (!deployment.serviceId) throw new ComposeNotFoundException();
		const record = await this.projects.findOne(
			deployment.organizationId,
			deployment.serviceId
		);
		const { service } = record;
		await this.deployments.deploy(context, {
			service,
			rollbackActive: false,
			resolveSource: () => this.releases.resolve(context, record),
			withImageDefaults: async (pod, readImage) =>
				withImageDefaults(
					pod,
					await this.store.preparedConfig(service.id, deployment.id),
					readImage
				),
			beforeRollout: async (release) => {
				if (deployment.freshVolumes) {
					await context.log([COMPOSE_LOG.deletingVolumes]);
					await this.deletions.removeData(service, context.signal);
					await context.log([COMPOSE_LOG.volumesDeleted]);
				}
				return release;
			},
			afterRollout: async () => {
				await this.store.markDeployed(service.id, deployment.id);
				await this.openPorts(context, service);
			},
		});
	}

	private async openPorts(
		context: DeploymentStepContext,
		service: Service
	): Promise<void> {
		const config = await this.store.preparedConfig(
			service.id,
			context.deployment.id
		);
		try {
			await this.ports.syncDeclared(service, declaredPorts(config));
		} catch (error) {
			if (context.signal.aborted) throw error;
			await context.log([COMPOSE_LOG.portsNotOpened(errorMessage(error))]);
		}
	}
}

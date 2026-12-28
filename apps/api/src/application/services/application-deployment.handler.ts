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
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { DeploymentHandler } from '../../deployment/decorators/deployment-handler.decorator';
import type {
	DeploymentHandlerTarget,
	DeploymentStepContext,
	DeploymentStepHandler,
} from '../../deployment/types/deployment-handler.types';
import { buildPatches } from '../../git-source/utils/build-patch.util';
import type { ServiceRelease } from '../../service/schemas/service-release.schema';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import { ServiceDeploymentService } from '../../service/services/rollout/service-deployment.service';
import type { ServiceImageSource } from '../../service/types/service-deployment.types';
import { withImageHealth } from '../../service/utils/readiness/container-health.util';
import type { Application } from '../entities/application.entity';
import { ApplicationNotFoundException } from '../exceptions/application-not-found.exception';
import { APPLICATION_SOURCE_ERRORS } from '../exceptions/application-source.exception';
import { portMismatch } from '../utils/application-port.util';
import {
	type ApplicationRecord,
	ApplicationService,
} from './application.service';
import { ApplicationBuildService } from './application-build.service';
import { ApplicationRegistryService } from './application-registry.service';
import { ApplicationSourceService } from './application-source.service';
import { ApplicationVariableService } from './application-variable.service';

const BUILD_STEP = 'Building the image';

@Injectable()
@DeploymentHandler()
export class ApplicationDeploymentHandler implements DeploymentStepHandler {
	readonly targets: readonly DeploymentHandlerTarget[] = [
		{
			ownerKind: DeploymentOwnerKind.SERVICE,
			serviceKind: ServiceKind.APPLICATION,
		},
	];

	constructor(
		private readonly entityManager: EntityManager,
		private readonly applications: ApplicationService,
		private readonly registries: ApplicationRegistryService,
		private readonly sources: ApplicationSourceService,
		private readonly builds: ApplicationBuildService,
		private readonly deployments: ServiceDeploymentService,
		private readonly patches: ServicePatchService,
		private readonly variables: ApplicationVariableService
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
		if (!deployment.serviceId) throw new ApplicationNotFoundException();
		const record = await this.applications.findOne(
			deployment.organizationId,
			deployment.serviceId
		);
		await this.deployments.deploy(context, {
			service: record.service,
			rollbackActive: record.application.rollbackActive,
			resolveSource: () => this.resolveSource(context, record),
			withImageDefaults: withImageHealth,
			beforeRollout: async (release) => {
				await this.logPortMismatch(context, record, release);
				return release;
			},
		});
	}

	private async logPortMismatch(
		context: DeploymentStepContext,
		{ service, application }: ApplicationRecord,
		{ env }: ServiceRelease
	): Promise<void> {
		const port = await this.variables.domainPort(service.id);
		const mismatch =
			port === null ? null : portMismatch(application, env, port);
		if (mismatch) await context.log([mismatch]);
	}

	private async resolveSource(
		context: DeploymentStepContext,
		record: ApplicationRecord
	): Promise<ServiceImageSource> {
		const { service, application } = record;
		const patches = await this.patches.enabledForService(
			service.organizationId,
			service.id
		);
		return {
			...(application.sourceType === ApplicationSourceType.DOCKER
				? await this.dockerImage(application)
				: await context.step(BUILD_STEP, () =>
						this.builds.build(context, record, buildPatches(patches))
					)),
			source: await this.sources.configuration(service, application, patches),
		};
	}

	private async dockerImage(
		application: Application
	): Promise<Pick<ServiceImageSource, 'image' | 'registry'>> {
		const { dockerImage } = application;
		if (!dockerImage) throw APPLICATION_SOURCE_ERRORS.notDeployable();
		return {
			image: dockerImage,
			registry: await this.registries.findForImage(application, dockerImage),
		};
	}
}

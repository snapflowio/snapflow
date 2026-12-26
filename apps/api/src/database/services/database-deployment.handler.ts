/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { DeploymentHandler } from '../../deployment/decorators/deployment-handler.decorator';
import type {
	DeploymentHandlerTarget,
	DeploymentStepContext,
	DeploymentStepHandler,
} from '../../deployment/types/deployment-handler.types';
import { RegistrySourceService } from '../../registry/services/registry-source.service';
import type { ServiceRelease } from '../../service/schemas/service-release.schema';
import { ServiceDeploymentService } from '../../service/services/rollout/service-deployment.service';
import { mountPathCovers } from '../../service/utils/mount-path.util';
import { ContainerMountKind } from '../../workload/enums/container-mount-kind.enum';
import { DATABASE_ENGINES } from '../engines/database-engines';
import type { Database } from '../entities/database.entity';
import { DatabaseNotFoundException } from '../exceptions/database-not-found.exception';
import { DATABASE_ERRORS } from '../exceptions/database-rule.exception';
import { DatabaseService } from './database.service';
import { DatabaseDataService } from './database-data.service';
import { DatabaseExternalPortService } from './database-external-port.service';
import { DatabaseRuntimeService } from './database-runtime.service';
import { DatabaseTlsService } from './database-tls.service';
import { DatabaseVersionService } from './database-version.service';

@Injectable()
@DeploymentHandler()
export class DatabaseDeploymentHandler implements DeploymentStepHandler {
	readonly targets: readonly DeploymentHandlerTarget[] = [
		{
			ownerKind: DeploymentOwnerKind.SERVICE,
			serviceKind: ServiceKind.DATABASE,
		},
	];

	constructor(
		private readonly entityManager: EntityManager,
		private readonly databases: DatabaseService,
		private readonly runtimes: DatabaseRuntimeService,
		private readonly data: DatabaseDataService,
		private readonly versions: DatabaseVersionService,
		private readonly registries: RegistrySourceService,
		private readonly deployments: ServiceDeploymentService,
		private readonly tls: DatabaseTlsService,
		private readonly externalPorts: DatabaseExternalPortService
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
		const { organizationId, serviceId } = context.deployment;
		if (!serviceId) throw new DatabaseNotFoundException();
		await this.renewCertificate(organizationId, serviceId);
		const record = await this.databases.findOne(organizationId, serviceId);
		const { service, database } = record;
		await this.deployments.deploy(context, {
			service,
			rollbackActive: database.rollbackActive,
			resolveSource: async () => ({
				image: database.image,
				registry: await this.registries.findOrganizationRegistryByImageName(
					database.image,
					organizationId
				),
				source: this.runtimes.configuration(record),
			}),
			dataVersion: (image, registry) =>
				this.versions.ofImage(database, image, registry),
			beforeRollout: async (release) => {
				assertDataMounted(database, release);
				await this.data.awaitReplaced(record, context);
				await this.data.discardUnfinished(record, context);
				return {
					...release,
					changesDataFormat: await this.versions.changesDataFormat(
						database,
						await this.data.find(record),
						release,
						context
					),
				};
			},
			afterRollout: async (release) => {
				await this.versions.record(record, release);
				await this.externalPorts.retarget(record);
			},
		});
	}

	private renewCertificate(
		organizationId: string,
		serviceId: string
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const record = await this.databases.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			await this.tls.ensure(manager, record);
			await manager.flush();
		});
	}
}

function assertDataMounted(
	{ engine }: Database,
	{ env, pod }: ServiceRelease
): void {
	const { dataPath, dataPathVariable } = DATABASE_ENGINES[engine];
	const configured = dataPathVariable ? env[dataPathVariable] : undefined;
	const mounted = (pod.spec.containers[0].mounts ?? []).some(
		({ kind, target }) =>
			kind === ContainerMountKind.DATA_VOLUME &&
			(mountPathCovers(target, configured ?? dataPath) ||
				(!configured && mountPathCovers(dataPath, target)))
	);
	if (!mounted) throw DATABASE_ERRORS.dataNotMounted(configured ?? dataPath);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import { WorkInterruptedError } from '../../../common/exceptions/work-interrupted.exception';
import type { Deployment } from '../../../deployment/entities/deployment.entity';
import { DeploymentService } from '../../../deployment/services/deployment.service';
import {
	type DeploymentEnqueue,
	type DeploymentOrigin,
	DeploymentQueueService,
} from '../../../deployment/services/deployment-queue.service';
import { environmentMachine } from '../../../environment/queries/environment-machine.query';
import type { ProjectScope } from '../../../organization/utils/project-scope.util';
import { SERVICE_DEPLOYMENT_TITLES } from '../../constants/service.constants';
import type { DeployServiceDto } from '../../dto/service-action.dto';
import { Service } from '../../entities/service.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import { withDefaultHealth } from '../../utils/readiness/container-health.util';
import { newRefreshToken } from '../../utils/refresh-token.util';
import { sourceEntries } from '../../utils/service-configuration.util';
import { ServiceConfigurationService } from '../configuration/service-configuration.service';
import { ServiceEnvResolver } from '../configuration/service-env-resolver.service';
import { ServiceRolloutService } from '../rollout/service-rollout.service';
import { ServiceEndpointService } from '../runtime/service-endpoint.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';
import { ServiceService } from '../service.service';
import { ServiceKindRegistry } from '../service-kind.registry';

export type ServiceDeploymentKind =
	| DeploymentKind.DEPLOY
	| DeploymentKind.RELOCATE
	| DeploymentKind.REDEPLOY;

const DEPLOYMENT_TITLES: Readonly<Record<ServiceDeploymentKind, string>> = {
	[DeploymentKind.DEPLOY]: SERVICE_DEPLOYMENT_TITLES.DEPLOY,
	[DeploymentKind.RELOCATE]: SERVICE_DEPLOYMENT_TITLES.RELOCATE,
	[DeploymentKind.REDEPLOY]: SERVICE_DEPLOYMENT_TITLES.REDEPLOY,
};

function deploymentSlot({
	id,
}: Service): Pick<DeploymentEnqueue, 'owner' | 'queueGroup'> {
	return {
		owner: { kind: DeploymentOwnerKind.SERVICE, id },
		queueGroup: id,
	};
}

@Injectable()
export class ServiceActionService {
	private readonly logger = new Logger(ServiceActionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly queue: DeploymentQueueService,
		private readonly deployments: DeploymentService,
		private readonly envResolver: ServiceEnvResolver,
		private readonly rollout: ServiceRolloutService,
		private readonly configurations: ServiceConfigurationService,
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly kinds: ServiceKindRegistry,
		private readonly endpoints: ServiceEndpointService
	) {}

	enqueue(
		organizationId: string,
		serviceId: string,
		kind: ServiceDeploymentKind,
		input: DeployServiceDto,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (input.freshVolumes && service.kind !== ServiceKind.COMPOSE) {
				throw SERVICE_ERRORS.freshVolumesUnavailable();
			}
			if (
				input.commit &&
				(kind !== DeploymentKind.DEPLOY || !(await this.hasGitSource(service)))
			) {
				throw SERVICE_ERRORS.commitUnavailable();
			}
			return this.enqueueFor(
				manager,
				service,
				kind,
				{ ...input, title: input.title || DEPLOYMENT_TITLES[kind] },
				input.commit ? { ...origin, sourceCommit: input.commit } : origin
			);
		});
	}

	move(
		organizationId: string,
		serviceId: string,
		environmentId: string,
		userId: string,
		scope: ProjectScope,
		origin: DeploymentOrigin
	): Promise<Service> {
		return this.entityManager.transactional(async (manager) => {
			const targetMachineId = await environmentMachine(manager, environmentId);
			const { service, moved } = await this.services.move(
				manager,
				organizationId,
				serviceId,
				environmentId,
				userId,
				scope
			);
			if (!moved || service.deployTargetOverride || targetMachineId === null) {
				return service;
			}
			const running = await this.workloads.live(service.id);
			if (running.some(({ machineId }) => machineId !== targetMachineId)) {
				await this.enqueueFor(
					manager,
					service,
					DeploymentKind.RELOCATE,
					{ title: SERVICE_DEPLOYMENT_TITLES.MOVED },
					origin
				);
			}
			return service;
		});
	}

	enqueueFor(
		manager: EntityManager,
		service: Service,
		kind: ServiceDeploymentKind,
		input: DeployServiceDto & Pick<DeploymentEnqueue, 'machineId'>,
		origin: DeploymentOrigin
	): Promise<Deployment> {
		return this.queue.enqueue(manager, {
			organizationId: service.organizationId,
			kind,
			...deploymentSlot(service),
			title: input.title,
			description: input.description,
			freshVolumes: input.freshVolumes,
			machineId: input.machineId,
			origin,
		});
	}

	assertDeployable(
		manager: EntityManager,
		service: Service,
		origin: DeploymentOrigin
	): Promise<void> {
		return this.queue.assertAccepted(manager, {
			...deploymentSlot(service),
			origin,
		});
	}

	async reload(organizationId: string, serviceId: string): Promise<Service> {
		const service = await this.services.findOne(organizationId, serviceId);
		if (service.kind === ServiceKind.COMPOSE) {
			throw SERVICE_ERRORS.reloadUnavailable();
		}
		let replacing = false;
		try {
			await this.rollout.rollOut(
				service,
				async () => {
					const release = await this.reloadedRelease(service);
					await this.setStatus(service, ServiceStatus.IDLE);
					replacing = true;
					return release;
				},
				{
					deploymentId: null,
					signal: new AbortController().signal,
					log: async (lines) => {
						for (const line of lines) this.logger.debug(line);
					},
				}
			);
		} catch (error) {
			if (error instanceof WorkInterruptedError) {
				throw SERVICE_ERRORS.rolloutInterrupted(error);
			}
			if (replacing) await this.setStatus(service, ServiceStatus.ERROR);
			throw error instanceof HttpException
				? error
				: SERVICE_ERRORS.reloadFailed(error);
		}
		await this.setStatus(service, ServiceStatus.DONE);
		return service;
	}

	start(organizationId: string, serviceId: string): Promise<Service> {
		return this.whileSettled(
			organizationId,
			serviceId,
			async (service, signal) => {
				const started = await this.lifecycle.start(service.id, signal);
				if (started === 0) throw SERVICE_ERRORS.notDeployed();
				await this.setStatus(service, ServiceStatus.DONE);
			}
		);
	}

	stop(organizationId: string, serviceId: string): Promise<Service> {
		return this.whileSettled(
			organizationId,
			serviceId,
			async (service, signal) => {
				await this.lifecycle.stop(service.id, signal);
				await this.setStatus(service, ServiceStatus.IDLE);
			}
		);
	}

	async refreshToken(
		organizationId: string,
		serviceId: string
	): Promise<Service> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			service.refreshToken = newRefreshToken();
			return service;
		});
	}

	async cleanQueue(organizationId: string, serviceId: string): Promise<void> {
		const service = await this.services.findOne(organizationId, serviceId);
		await this.deployments.cleanQueue(organizationId, service.id);
	}

	private async hasGitSource(service: Service): Promise<boolean> {
		const source = await this.kinds.source(service);
		return source.some(
			({ field }) => field === ServiceConfigurationField.GIT_BRANCH
		);
	}

	private async reloadedRelease(service: Service): Promise<ServiceRelease> {
		const running = await this.workloads.currentImage(service.id);
		if (!running) throw SERVICE_ERRORS.notDeployed();
		await this.lifecycle.assertNotRestoring(service.id);
		const { versionId, configuration } =
			await this.configurations.deployedVersion(service);
		const version = await this.rollout.imagePod(
			service,
			running.image,
			await this.envResolver.resolve(service),
			sourceEntries(configuration)
		);
		const imageHealth =
			running.health?.probe.kind === 'exec' &&
			!configuration.some(
				({ field }) => field === ServiceConfigurationField.HEALTH_CHECK
			)
				? running.health
				: null;
		const { spec, restart } = version.pod;
		const pod = await this.endpoints.withEndpointHealth(service.id, {
			spec: {
				...spec,
				containers: spec.containers.map((container) =>
					withDefaultHealth(container, imageHealth)
				),
			},
			restart,
		});
		return this.rollout.release(service, {
			...version,
			pod,
			versionId,
			env: { ...running.sourceEnv, ...version.env },
			registries: running.registries,
		});
	}

	private async whileSettled(
		organizationId: string,
		serviceId: string,
		change: (service: Service, signal: AbortSignal) => Promise<void>
	): Promise<Service> {
		const service = await this.services.findOne(organizationId, serviceId);
		await this.rollout.whileIdle(service, async (signal) => {
			await this.rollout.assertNotDeploying(service);
			await change(service, signal);
		});
		return service;
	}

	private async setStatus(
		service: Service,
		status: ServiceStatus
	): Promise<void> {
		await this.entityManager
			.fork()
			.nativeUpdate(Service, { id: service.id }, { status });
		service.status = status;
	}
}

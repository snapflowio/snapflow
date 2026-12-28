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
import type { Application } from '../../application/entities/application.entity';
import { DeploymentCommandPhase } from '../../deployment/enums/deployment-command-phase.enum';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { isDeploymentResumable } from '../../deployment/utils/deployment-resumption.util';
import { placementFailure } from '../../environment/utils/placement-failure.util';
import { SERVICE_ROUTE_ACTIVATION } from '../../networking/constants/service-route.constants';
import { isCapacityError } from '../../placement/utils/capacity-error.util';
import type { Registry } from '../../registry/entities/registry.entity';
import { RegistryImageService } from '../../registry/services/registry-image.service';
import {
	DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
	SERVICE_ROLLOUT_LOG,
} from '../../service/constants/service.constants';
import type { Service } from '../../service/entities/service.entity';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import type { ServiceRelease } from '../../service/schemas/service-release.schema';
import { ServiceMountService } from '../../service/services/data/service-mount.service';
import { ServicePlacementService } from '../../service/services/relocation/service-placement.service';
import { ServiceDeploymentCommandService } from '../../service/services/rollout/service-deployment-command.service';
import { ServiceRolloutService } from '../../service/services/rollout/service-rollout.service';
import { ServiceReadinessService } from '../../service/services/runtime/service-readiness.service';
import {
	type ServiceReplicaPlan,
	ServiceReplicaService,
} from '../../service/services/runtime/service-replica.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../../service/services/runtime/service-workload-lifecycle.service';
import { ServiceKindRegistry } from '../../service/services/service-kind.registry';
import { isQuotaError } from '../../service/utils/quota-error.util';
import { withImageHealth } from '../../service/utils/readiness/container-health.util';
import {
	EndpointProtocol,
	withEndpointHealth,
} from '../../service/utils/readiness/endpoint-health.util';
import type { Workload } from '../../workload/entities/workload.entity';
import {
	PREVIEW_LOG,
	PREVIEW_STEPS,
} from '../constants/preview-deployment.constants';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PREVIEW_DEPLOYMENT_ERRORS } from '../exceptions/preview-deployment.exception';
import { previewWorkloadOwner } from '../utils/preview-owner.util';
import { previewPod } from '../utils/preview-pod.util';
import { PreviewDeploymentService } from './preview-deployment.service';
import { PreviewRoutingService } from './preview-routing.service';

export interface PreviewRelease {
	preview: PreviewDeployment;
	service: Service;
	application: Application;
	image: string;
	registry: Registry;
	env: Readonly<Record<string, string>>;
	url: string;
}

@Injectable()
export class PreviewRolloutService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly previews: PreviewDeploymentService,
		private readonly routing: PreviewRoutingService,
		private readonly placements: ServicePlacementService,
		private readonly workloads: ServiceWorkloadService,
		private readonly replicas: ServiceReplicaService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly readiness: ServiceReadinessService,
		private readonly images: RegistryImageService,
		private readonly mounts: ServiceMountService,
		private readonly kinds: ServiceKindRegistry,
		private readonly serviceRollouts: ServiceRolloutService,
		private readonly commands: ServiceDeploymentCommandService
	) {}

	async rollOut(
		context: DeploymentStepContext,
		release: PreviewRelease
	): Promise<ServiceRelease> {
		const { deployment, interruption } = context;
		const plan = await this.plan(release, deployment.id);
		const commandRelease = this.commandRelease(release.service, plan);
		await context.record({ rolloutStartedAt: new Date() });
		const live = await this.workloads.liveOf(plan.owner);
		const started = live.filter(
			({ deploymentId }) => deploymentId === deployment.id
		);
		const previous = live.filter(
			({ deploymentId }) => deploymentId !== deployment.id
		);
		const created =
			started.length > 0
				? started
				: await this.create(context, release, plan, previous);
		try {
			await this.launch(context, release, commandRelease, created, previous);
		} catch (error) {
			if (!isDeploymentResumable(error, interruption)) {
				await this.lifecycle.destroy(created, interruption);
			}
			throw error;
		}
		await this.retire(context, created, previous);
		await context.log([PREVIEW_LOG.routed(release.url)]);
		return commandRelease;
	}

	async runPostDeploy(
		context: DeploymentStepContext,
		{ preview }: PreviewRelease,
		release: ServiceRelease
	): Promise<void> {
		if (!release.commands.postDeploy) return;
		await context.step(PREVIEW_STEPS.POST_DEPLOY, async () => {
			const replica = (
				await this.workloads.liveOf(previewWorkloadOwner(preview))
			).find(({ deploymentId }) => deploymentId === context.deployment.id);
			await this.commands.runPostDeploy(context, {
				release,
				workloadId: replica?.id,
				assertHeld: (manager) => this.assertHeld(manager, context),
			});
		});
	}

	private async plan(
		{ preview, service, application, image, registry, env }: PreviewRelease,
		deploymentId: string
	): Promise<ServiceReplicaPlan> {
		const resources: ServiceRelease['resources'] = {
			cpu: service.cpu,
			cpuClass: service.cpuClass,
			memoryGiB: service.memoryGiB,
			diskGiB: service.diskGiB,
			gpu: service.gpu,
			gpuType: service.gpuType,
			interruptible: service.interruptible,
		};
		const placement = await this.placements.resolve(service);
		await this.placements.assertGpuReachable(service, placement, resources);
		const mounts = await this.mounts.listForService(
			service.organizationId,
			service.id
		);
		const { defaults: production = {} } = await this.kinds.runtime(service);
		return {
			owner: previewWorkloadOwner(preview),
			pod: withEndpointHealth(
				await withImageHealth(
					previewPod({ service, application, image, mounts, production }),
					(name) => this.images.configuration(name, registry)
				),
				[
					{
						container: null,
						port: application.previewPort,
						protocol: EndpointProtocol.HTTP,
					},
				]
			),
			env,
			resources,
			registries: { [image]: registry.id },
			placement,
			dataVolume: null,
			deploymentId,
		};
	}

	private commandRelease(
		service: Service,
		{ pod, env, registries, deploymentId }: ServiceReplicaPlan
	): ServiceRelease {
		return this.serviceRollouts.release(service, {
			versionId: deploymentId,
			pod,
			env,
			configuration: [],
			registries,
		});
	}

	private async create(
		context: DeploymentStepContext,
		{ service }: PreviewRelease,
		plan: ServiceReplicaPlan,
		previous: readonly Workload[]
	): Promise<readonly Workload[]> {
		const start = () =>
			this.replicas.create(service, 1, plan, (manager) =>
				this.assertHeld(manager, context)
			);
		try {
			return await start();
		} catch (error) {
			const full = isCapacityError(error) || isQuotaError(error);
			if (!full || previous.length === 0) {
				throw placementFailure(error, plan.placement);
			}
		}
		await context.log([SERVICE_ROLLOUT_LOG.rollingFallback]);
		await this.replicas.assertReplaceable(service, 1, plan, previous);
		await context.log([SERVICE_ROLLOUT_LOG.stoppingPrevious(previous.length)]);
		await this.lifecycle.destroyAndWait(
			previous,
			null,
			DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
			context.signal
		);
		await context.log([SERVICE_ROLLOUT_LOG.previousStopped]);
		try {
			return await start();
		} catch (error) {
			throw placementFailure(error, plan.placement);
		}
	}

	private async launch(
		context: DeploymentStepContext,
		{ url }: PreviewRelease,
		release: ServiceRelease,
		created: readonly Workload[],
		previous: readonly Workload[]
	): Promise<void> {
		const { signal } = context;
		const machineId = created[0]?.machineId;
		if (machineId) {
			await context.record({ machineId });
			await context.log([
				SERVICE_ROLLOUT_LOG.placed(created.length, machineId),
			]);
		}
		await this.runPreDeploy(context, release, created);
		await context.log([SERVICE_ROLLOUT_LOG.waitingReady]);
		await this.readiness.awaitNewReady(created, release.pod, context);
		await context.log([SERVICE_ROLLOUT_LOG.ready, PREVIEW_LOG.routing(url)]);
		await this.route(context, [...previous, ...created]);
		if (!(await this.routing.waitRouted(created, signal))) {
			throw PREVIEW_DEPLOYMENT_ERRORS.routingTimeout(
				SERVICE_ROUTE_ACTIVATION.timeoutSeconds
			);
		}
	}

	private async runPreDeploy(
		context: DeploymentStepContext,
		release: ServiceRelease,
		[first]: readonly Workload[]
	): Promise<void> {
		const { preDeploy } = release.commands;
		if (!preDeploy || !first) return;
		const failure = await this.commands.run({
			deploymentId: context.deployment.id,
			phase: DeploymentCommandPhase.PRE_DEPLOY,
			command: preDeploy,
			release,
			workloadId: first.id,
			signal: context.signal,
			interruption: context.interruption,
			log: (lines) => context.log(lines),
			assertHeld: (manager) => this.assertHeld(manager, context),
		});
		if (failure !== null) throw SERVICE_ERRORS.preDeployCommandFailed(failure);
	}

	private async assertHeld(
		manager: EntityManager,
		{ deployment }: DeploymentStepContext
	): Promise<void> {
		await this.previews.assertHeld(manager, deployment);
	}

	private async retire(
		context: DeploymentStepContext,
		created: readonly Workload[],
		previous: readonly Workload[]
	): Promise<void> {
		if (previous.length === 0) return;
		const { signal, interruption } = context;
		await this.route(context, created);
		await context.log([SERVICE_ROLLOUT_LOG.drainingPrevious]);
		if (!(await this.routing.waitDrained(previous, signal))) {
			await context.log([PREVIEW_LOG.routesKept]);
		}
		await this.lifecycle.destroy(previous, interruption);
		await context.log([SERVICE_ROLLOUT_LOG.previousStopped]);
	}

	private route(
		{ deployment }: DeploymentStepContext,
		workloads: readonly Workload[]
	) {
		return this.entityManager.fork().transactional(async (manager) =>
			this.routing.sync(
				manager,
				await this.previews.assertHeld(manager, deployment),
				workloads.map(({ id }) => id)
			)
		);
	}
}

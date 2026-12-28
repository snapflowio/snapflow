/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { RollbackState } from '@snapflow/schemas/deployment/enums/rollback-state.enum';
import { ROLLBACK_LOG } from '../../../deployment/constants/deployment.constants';
import { DEPLOYMENT_ERRORS } from '../../../deployment/exceptions/deployment.exception';
import { RollbackService } from '../../../deployment/services/rollback.service';
import type { DeploymentStepContext } from '../../../deployment/types/deployment-handler.types';
import { deploymentErrorMessage } from '../../../deployment/utils/deployment-error.util';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import type { Registry } from '../../../registry/entities/registry.entity';
import { RegistryImageService } from '../../../registry/services/registry-image.service';
import { wasDisplaced } from '../../../workload/utils/state/displaced-workload.util';
import { DEPLOYMENT_COMMAND_LOG } from '../../constants/deployment-command.constants';
import type { Service } from '../../entities/service.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import type {
	ServiceDeploymentPlan,
	ServiceDeploymentSource,
	ServicePodSource,
} from '../../types/service-deployment.types';
import {
	parseRelease,
	podImages,
	releaseImages,
	serializeRelease,
	withPodImages,
} from '../../utils/rollout/service-release.util';
import { ServiceConfigurationService } from '../configuration/service-configuration.service';
import { ServiceEnvResolver } from '../configuration/service-env-resolver.service';
import { ServiceRelocationPlanner } from '../relocation/service-relocation-planner.service';
import { ServiceEndpointService } from '../runtime/service-endpoint.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceDeploymentCommandService } from './service-deployment-command.service';
import { ServiceRolloutService } from './service-rollout.service';

const SERVICE_DEPLOYMENT_STEPS = {
	CONFIGURATION: 'Resolving the configuration',
	IMAGE: 'Pinning the image digest',
	ROLLOUT: 'Rolling out',
	ROLLBACK_SAVE: 'Saving the rollback',
	ROLLBACK_LOAD: 'Loading the rollback',
	POST_DEPLOY: 'Running the post-deployment command',
} as const;

const SERVICE_DEPLOYMENT_LOG = {
	staysOnMachine:
		'The service can stay on its machine again, so it does not move',
	signingIn: (registryName: string) => `Signing in with ${registryName}`,
} as const;

type PinnedPod = Pick<ServicePodSource, 'pod' | 'registries'>;

@Injectable()
export class ServiceDeploymentService {
	constructor(
		private readonly envResolver: ServiceEnvResolver,
		private readonly images: RegistryImageService,
		private readonly rollout: ServiceRolloutService,
		private readonly commands: ServiceDeploymentCommandService,
		private readonly workloads: ServiceWorkloadService,
		private readonly rollbacks: RollbackService,
		private readonly configurations: ServiceConfigurationService,
		private readonly relocations: ServiceRelocationPlanner,
		private readonly endpoints: ServiceEndpointService
	) {}

	assertRestorable(config: string): void {
		this.restorableRelease(config);
	}

	async deploy(
		context: DeploymentStepContext,
		plan: ServiceDeploymentPlan
	): Promise<void> {
		const { kind } = context.deployment;
		if (kind === DeploymentKind.RELOCATE) {
			await this.relocate(context, plan.service);
			return;
		}
		const restoring = kind === DeploymentKind.ROLLBACK;
		const release =
			(await this.rollout.interruptedRelease(
				plan.service,
				context.deployment.id
			)) ??
			(restoring
				? await this.restore(context, plan)
				: await this.prepare(context, plan));
		await this.rollOut(context, plan.service, () => Promise.resolve(release));
		await plan.afterRollout?.(release, context);
		if (plan.rollbackActive && !restoring) {
			await this.saveRollback(context, plan.service, release);
		}
		await this.runPostDeploy(context, plan.service, release);
	}

	private async relocate(
		context: DeploymentStepContext,
		service: Service
	): Promise<void> {
		const { id, trigger } = context.deployment;
		const interrupted = await this.rollout.interruptedRelease(service, id);
		if (
			!interrupted &&
			trigger === DeploymentTrigger.SYSTEM &&
			!(await this.relocations.isStillNeeded(service))
		) {
			await context.log([SERVICE_DEPLOYMENT_LOG.staysOnMachine]);
			return;
		}
		await this.rollOut(
			context,
			service,
			async () => interrupted ?? (await this.runningRelease(service))
		);
	}

	private async runningRelease(service: Service): Promise<ServiceRelease> {
		const serving = await this.workloads.serving(service.id);
		const running = await this.workloads.restorable(serving);
		const version = running
			? { ...running, ...(await this.deployed(service)) }
			: await this.rollout.lastRelease(service);
		if (!version) throw SERVICE_ERRORS.notDeployed();
		return {
			versionId: version.versionId,
			pod: version.pod,
			env: version.env,
			resources: version.resources,
			replicas: version.replicas,
			started: version.started || serving.some(wasDisplaced),
			registries: version.registries,
			dataVersion: null,
			changesDataFormat: false,
			configuration: version.configuration,
			commands: { preDeploy: null, postDeploy: null },
		};
	}

	private async deployed(
		service: Service
	): Promise<Pick<ServiceRelease, 'versionId' | 'configuration'>> {
		const { versionId, configuration } =
			await this.configurations.deployedVersion(service);
		return { versionId, configuration: [...configuration] };
	}

	private async runPostDeploy(
		context: DeploymentStepContext,
		service: Service,
		release: ServiceRelease
	): Promise<void> {
		if (!release.commands.postDeploy) return;
		await context.step(SERVICE_DEPLOYMENT_STEPS.POST_DEPLOY, async () => {
			const replica = (await this.workloads.live(service.id)).find(
				({ deploymentId }) => deploymentId === context.deployment.id
			);
			await this.commands.runPostDeploy(context, {
				release,
				workloadId: replica?.id,
			});
		});
	}

	private async prepare(
		context: DeploymentStepContext,
		plan: ServiceDeploymentPlan
	): Promise<ServiceRelease> {
		const version = await context.step(
			SERVICE_DEPLOYMENT_STEPS.CONFIGURATION,
			async () => this.podSource(plan.service, await plan.resolveSource())
		);
		const { pod, registries } = await context.step(
			SERVICE_DEPLOYMENT_STEPS.IMAGE,
			async () =>
				this.withImageDefaults(plan, await this.pinImages(context, version))
		);
		const release = this.rollout.release(plan.service, {
			versionId: context.deployment.id,
			pod,
			env: version.env,
			configuration: version.configuration,
			registries: Object.fromEntries(
				Object.entries(registries).map(([image, { id }]) => [image, id])
			),
		});
		const [{ image }] = pod.spec.containers;
		const versioned: ServiceRelease = {
			...release,
			dataVersion:
				(await plan.dataVersion?.(image, registries[image] ?? null)) ?? null,
		};
		return (await plan.beforeRollout?.(versioned, context)) ?? versioned;
	}

	private async podSource(
		service: Service,
		source: ServiceDeploymentSource
	): Promise<ServicePodSource> {
		if ('pod' in source) return source;
		const { image, registry, sourceEnv } = source;
		const version = await this.rollout.imagePod(
			service,
			image,
			await this.envResolver.resolve(service),
			source.source
		);
		return {
			...version,
			env: { ...sourceEnv, ...version.env },
			registries: registry ? { [image]: registry } : {},
		};
	}

	private async withImageDefaults(
		plan: ServiceDeploymentPlan,
		{ pod, registries }: PinnedPod
	): Promise<PinnedPod> {
		const imagePod =
			(await plan.withImageDefaults?.(pod, (image) =>
				this.images.configuration(image, registries[image] ?? null)
			)) ?? pod;
		return {
			pod: await this.endpoints.withEndpointHealth(plan.service.id, imagePod),
			registries,
		};
	}

	private async pinImages(
		context: DeploymentStepContext,
		{ pod, registries }: ServicePodSource
	): Promise<PinnedPod> {
		const pinned = new Map<string, string>();
		const pinnedRegistries: Record<string, Registry> = {};
		for (const image of podImages(pod)) {
			const registry = registries[image] ?? null;
			if (registry) {
				await context.log([
					SERVICE_DEPLOYMENT_LOG.signingIn(registry.registryName),
				]);
			}
			const digest = await this.images.pin(image, registry);
			await context.log([digest]);
			pinned.set(image, digest);
			if (registry) pinnedRegistries[digest] = registry;
		}
		return {
			pod: withPodImages(pod, ({ image }) => pinned.get(image) ?? image),
			registries: pinnedRegistries,
		};
	}

	private async restore(
		context: DeploymentStepContext,
		plan: ServiceDeploymentPlan
	): Promise<ServiceRelease> {
		const saved = await context.step(
			SERVICE_DEPLOYMENT_STEPS.ROLLBACK_LOAD,
			async () => {
				const point = await this.rollbacks.restorePoint(context.deployment);
				await context.log([ROLLBACK_LOG.restoring(point.version)]);
				const release = this.restorableRelease(point.config);
				const { preDeploy, postDeploy } = release.commands;
				if (preDeploy || postDeploy) {
					await context.log([DEPLOYMENT_COMMAND_LOG.skippedOnRollback]);
				}
				return {
					...release,
					pod: withPodImages(
						release.pod,
						({ name, image }) => point.images[name] ?? image
					),
					registries: { ...release.registries, ...point.registries },
					commands: { preDeploy: null, postDeploy: null },
				};
			}
		);
		const release = await this.rollout.withCurrentRuntime(plan.service, saved);
		return (await plan.beforeRollout?.(release, context)) ?? release;
	}

	private restorableRelease(config: string): ServiceRelease {
		const release = parseRelease(config);
		if (!release) throw DEPLOYMENT_ERRORS.rollbackOutdated();
		return release;
	}

	private rollOut(
		context: DeploymentStepContext,
		service: Service,
		resolveRelease: () => Promise<ServiceRelease>
	): Promise<void> {
		return context.step(SERVICE_DEPLOYMENT_STEPS.ROLLOUT, () =>
			this.rollout.rollOut(service, resolveRelease, {
				deploymentId: context.deployment.id,
				signal: context.signal,
				interruption: context.interruption,
				log: (lines) => context.log(lines),
			})
		);
	}

	private saveRollback(
		context: DeploymentStepContext,
		service: Service,
		release: ServiceRelease
	): Promise<void> {
		const { deployment, signal, interruption } = context;
		return context.step(SERVICE_DEPLOYMENT_STEPS.ROLLBACK_SAVE, async () => {
			try {
				if (await this.rollbacks.isRecorded(deployment.id)) return;
				const { version, state } = await this.rollbacks.record({
					deployment,
					serviceId: service.id,
					images: releaseImages(release),
					config: serializeRelease(release),
				});
				await context.log([
					ROLLBACK_LOG.saved(version),
					...(state === RollbackState.COPYING ? [ROLLBACK_LOG.copying] : []),
				]);
			} catch (error) {
				if (signal.aborted || isDeploymentResumable(error, interruption)) {
					throw error;
				}
				await context.log([
					ROLLBACK_LOG.notSaved(deploymentErrorMessage(error)),
				]);
			}
		});
	}
}

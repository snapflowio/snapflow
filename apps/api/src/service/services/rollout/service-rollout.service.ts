/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BeforeApplicationShutdown,
	Injectable,
	type OnModuleDestroy,
} from '@nestjs/common';
import { WorkInterruptedError } from '../../../common/exceptions/work-interrupted.exception';
import { runWithAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { DeploymentService } from '../../../deployment/services/deployment.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import type { ImageRegistries } from '../../../workload/types/image-registries.types';
import {
	SERVICE_ROLLOUT_LOCK,
	SERVICE_ROLLOUT_LOG,
	SERVICE_ROLLOUT_SHUTDOWN_REASON,
} from '../../constants/service.constants';
import type { Service } from '../../entities/service.entity';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import {
	isRolloutUnfinished,
	ServiceRolloutStage,
} from '../../enums/service-rollout-stage.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceConfiguration } from '../../schemas/service-configuration.schema';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import type { ServicePodSource } from '../../types/service-deployment.types';
import type { RolloutRun } from '../../types/service-rollout.types';
import { runtimeEntries } from '../../utils/service-configuration.util';
import { servicePod } from '../../utils/service-pod.util';
import { ServiceMountService } from '../data/service-mount.service';
import { ServiceKindRegistry } from '../service-kind.registry';
import { ServiceRolloutExecutor } from './service-rollout-executor.service';
import { ServiceRolloutRecordService } from './service-rollout-record.service';

export interface ReleaseVersion
	extends Pick<ServicePodSource, 'pod' | 'env' | 'configuration'> {
	versionId: string | null;
	registries: ImageRegistries;
}

export interface RolloutProgress {
	deploymentId: string | null;
	signal: AbortSignal;
	interruption?: AbortSignal;
	log(lines: readonly string[]): Promise<void>;
}

@Injectable()
export class ServiceRolloutService
	implements OnModuleDestroy, BeforeApplicationShutdown
{
	private readonly shutdown = new AbortController();
	private readonly active = new Set<Promise<unknown>>();

	constructor(
		private readonly mounts: ServiceMountService,
		private readonly kinds: ServiceKindRegistry,
		private readonly records: ServiceRolloutRecordService,
		private readonly executor: ServiceRolloutExecutor,
		private readonly locks: RedisLockProvider,
		private readonly deployments: DeploymentService
	) {}

	onModuleDestroy(): void {
		this.shutdown.abort(
			new WorkInterruptedError(SERVICE_ROLLOUT_SHUTDOWN_REASON)
		);
	}

	async beforeApplicationShutdown(): Promise<void> {
		await Promise.allSettled(this.active);
	}

	async imagePod(
		service: Service,
		image: string,
		env: Readonly<Record<string, string>>,
		source: ServiceConfiguration
	): Promise<Pick<ServicePodSource, 'pod' | 'env' | 'configuration'>> {
		const mounts = await this.mounts.listForService(
			service.organizationId,
			service.id
		);
		const runtime = await this.kinds.runtime(service);
		return {
			pod: servicePod(service, image, mounts, runtime),
			env: { ...runtime.defaults, ...env, ...runtime.env },
			configuration: [
				...source,
				...runtimeEntries(service, new Map(Object.entries(env)), mounts),
			],
		};
	}

	release(service: Service, version: ReleaseVersion): ServiceRelease {
		return {
			...version,
			configuration: [...version.configuration],
			resources: {
				cpu: service.cpu,
				cpuClass: service.cpuClass,
				memoryGiB: service.memoryGiB,
				diskGiB: service.diskGiB,
				gpu: service.gpu,
				gpuType: service.gpuType,
				interruptible: service.interruptible,
			},
			replicas: service.replicas,
			started: true,
			dataVersion: null,
			changesDataFormat: false,
			commands: {
				preDeploy: service.preDeployCommand,
				postDeploy: service.postDeployCommand,
			},
		};
	}

	async withCurrentRuntime(
		service: Service,
		release: ServiceRelease
	): Promise<ServiceRelease> {
		const { env } = await this.kinds.runtime(service);
		return { ...release, env: { ...release.env, ...env } };
	}

	async interruptedRelease(
		service: Service,
		deploymentId: string
	): Promise<ServiceRelease | null> {
		const record = await this.records.find(service.id);
		return record?.deploymentId === deploymentId
			? this.records.release(service, record)
			: null;
	}

	async lastRelease(service: Service): Promise<ServiceRelease | null> {
		const record = await this.records.find(service.id);
		return record && this.records.release(service, record);
	}

	async rollOut(
		service: Service,
		resolveRelease: () => Promise<ServiceRelease>,
		progress: RolloutProgress
	): Promise<void> {
		const work = async (run: RolloutRun): Promise<true> => {
			if (!progress.deploymentId) await this.assertNotDeploying(service);
			const record = await this.records.find(service.id);
			if (record && this.belongsTo(record, progress)) {
				await this.executor.resume(
					service,
					record,
					await resolveRelease(),
					run
				);
				return true;
			}
			if (record && isRolloutUnfinished(record.stage)) {
				await this.executor.settle(service, record, run);
			}
			await this.executor.start(service, await resolveRelease(), run);
			return true;
		};
		if (await this.exclusively(service, progress, 0, work)) return;
		if (!progress.deploymentId) throw SERVICE_ERRORS.rolloutInProgress();
		await progress.log([SERVICE_ROLLOUT_LOG.waitingForRollout]);
		const waited = await this.exclusively(
			service,
			progress,
			Number.POSITIVE_INFINITY,
			work
		);
		if (!waited) throw SERVICE_ERRORS.rolloutInProgress();
	}

	recover(
		service: Service,
		progress: Omit<RolloutProgress, 'signal' | 'interruption'>
	): Promise<boolean | null> {
		const { signal } = this.shutdown;
		return this.exclusively(
			service,
			{ ...progress, signal },
			0,
			async (run) => {
				const record = await this.records.find(service.id);
				if (
					!record ||
					!isRolloutUnfinished(record.stage) ||
					record.deploymentId !== progress.deploymentId
				) {
					return null;
				}
				return this.executor.settle(service, record, run);
			}
		);
	}

	async assertNotDeploying({ id }: Service): Promise<void> {
		if (await this.deployments.isDeploying(id)) {
			throw SERVICE_ERRORS.deploymentRunning();
		}
	}

	async whileIdle<Result>(
		service: Service,
		work: (signal: AbortSignal) => Promise<Result>
	): Promise<Result> {
		const outcome = await this.exclusively(
			service,
			{
				deploymentId: null,
				signal: this.shutdown.signal,
				log: () => Promise.resolve(),
			},
			0,
			async ({ signal }) => {
				const record = await this.records.find(service.id);
				if (record && isRolloutUnfinished(record.stage)) {
					throw SERVICE_ERRORS.rolloutInProgress();
				}
				return { result: await work(signal) };
			}
		);
		if (!outcome) throw SERVICE_ERRORS.rolloutInProgress();
		return outcome.result;
	}

	async firstStartFailed({ id }: Service): Promise<boolean> {
		const record = await this.records.find(id);
		return (
			record?.stage === ServiceRolloutStage.FAILED &&
			record.previousWorkloadIds.length === 0
		);
	}

	private belongsTo(
		record: ServiceRollout,
		{ deploymentId }: RolloutProgress
	): boolean {
		return deploymentId !== null && record.deploymentId === deploymentId;
	}

	private async exclusively<Result>(
		service: Service,
		progress: RolloutProgress,
		waitMilliseconds: number,
		work: (run: RolloutRun) => Promise<Result>
	): Promise<Result | null> {
		const stopping = AbortSignal.any([
			this.shutdown.signal,
			...(progress.interruption ? [progress.interruption] : []),
		]);
		const lease = await this.untilInterrupted(stopping, () =>
			runWithAbortSignal(AbortSignal.any([progress.signal, stopping]), () =>
				this.locks.acquireWithin(
					`${SERVICE_ROLLOUT_LOCK.keyPrefix}${service.id}`,
					SERVICE_ROLLOUT_LOCK.ttlSeconds,
					waitMilliseconds
				)
			)
		);
		if (!lease) return null;
		const interruption = AbortSignal.any([lease.signal, stopping]);
		const running = this.locks.holding(lease, () =>
			this.untilInterrupted(interruption, () =>
				work({
					...progress,
					interruption,
					signal: AbortSignal.any([progress.signal, interruption]),
				})
			)
		);
		this.active.add(running);
		try {
			return await running;
		} finally {
			this.active.delete(running);
		}
	}

	private async untilInterrupted<Result>(
		interruption: AbortSignal,
		work: () => Promise<Result>
	): Promise<Result> {
		try {
			interruption.throwIfAborted();
			return await work();
		} catch (error) {
			if (!interruption.aborted || error instanceof WorkInterruptedError) {
				throw error;
			}
			throw new WorkInterruptedError(SERVICE_ROLLOUT_SHUTDOWN_REASON, {
				cause: interruption.reason,
			});
		}
	}
}

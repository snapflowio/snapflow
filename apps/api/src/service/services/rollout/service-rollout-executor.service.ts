/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import * as z from 'zod';
import { assertOwnerNotHeld } from '../../../abuse/queries/abuse-hold.query';
import { errorMessage } from '../../../common/utils/error/error.util';
import { deploymentErrorMessage } from '../../../deployment/utils/deployment-error.util';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import { workloadPodSchema } from '../../../machine/dto/contract/workload-pod.dto';
import type { Workload } from '../../../workload/entities/workload.entity';
import { wasDisplaced } from '../../../workload/utils/state/displaced-workload.util';
import {
	SERVICE_ROLLOUT_LOG,
	SERVICE_ROLLOUT_MAXIMUM_RECOVERIES,
} from '../../constants/service.constants';
import type { Service } from '../../entities/service.entity';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { DataMoveSource } from '../../enums/data-move-source.enum';
import { ServiceRolloutStage } from '../../enums/service-rollout-stage.enum';
import { ServiceRolloutStrategy } from '../../enums/service-rollout-strategy.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceRelease } from '../../schemas/service-release.schema';
import type {
	Rollout,
	RolloutRun,
	RolloutTarget,
} from '../../types/service-rollout.types';
import {
	canRestoreAgain,
	failureOf,
} from '../../utils/rollout/rollout-failure.util';
import { serviceOwner } from '../../utils/service-owner.util';
import { ServiceConfigurationService } from '../configuration/service-configuration.service';
import { ServiceEnvironmentNetworkService } from '../configuration/service-environment-network.service';
import {
	type DataMove,
	ServiceDataVolumeService,
} from '../data/service-data-volume.service';
import { ServicePlacementService } from '../relocation/service-placement.service';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';
import { ServiceRolloutLaunchService } from './service-rollout-launch.service';
import { ServiceRolloutRecordService } from './service-rollout-record.service';
import { ServiceRolloutReplacementService } from './service-rollout-replacement.service';
import { ServiceRolloutUndoService } from './service-rollout-undo.service';

function canFinishLater({ stage }: ServiceRollout): boolean {
	return stage === ServiceRolloutStage.ROUTED;
}

function isSourceIntact(move: DataMove | null): boolean {
	return move === null || move.source === DataMoveSource.LIVE;
}

function assertPodAccepted({ pod }: ServiceRelease): void {
	const parsed = workloadPodSchema.safeParse(pod.spec);
	if (!parsed.success) {
		throw SERVICE_ERRORS.configurationRejected(z.prettifyError(parsed.error));
	}
}

@Injectable()
export class ServiceRolloutExecutor {
	private readonly logger = new Logger(ServiceRolloutExecutor.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly placements: ServicePlacementService,
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly configurations: ServiceConfigurationService,
		private readonly records: ServiceRolloutRecordService,
		private readonly launches: ServiceRolloutLaunchService,
		private readonly replacements: ServiceRolloutReplacementService,
		private readonly undo: ServiceRolloutUndoService,
		private readonly routing: ServiceRoutingNotifier,
		private readonly network: ServiceEnvironmentNetworkService
	) {}

	async start(
		service: Service,
		release: ServiceRelease,
		run: RolloutRun
	): Promise<void> {
		run.signal.throwIfAborted();
		assertPodAccepted(release);
		await assertOwnerNotHeld(
			this.entityManager.fork(),
			serviceOwner(service.id)
		);
		const target = await this.target(service, release, run);
		const previous = await this.workloads.live(service.id);
		const record = await this.records.start(service, {
			deploymentId: run.deploymentId,
			strategy:
				!target.plan.dataVolume && previous.length > 0
					? ServiceRolloutStrategy.ROLLING
					: ServiceRolloutStrategy.RECREATE,
			release,
			previous: isSourceIntact(target.dataMove)
				? await this.workloads.restorable(previous)
				: null,
			previousWorkloadIds: previous.map(({ id }) => id),
		});
		try {
			await this.settling(record, run, () =>
				this.proceed({ ...target, record, previous, created: [] })
			);
		} catch (error) {
			await this.undo.discardUnusedData(target, record);
			throw error;
		}
	}

	async resume(
		service: Service,
		record: ServiceRollout,
		release: ServiceRelease,
		run: RolloutRun
	): Promise<void> {
		if (record.stage === ServiceRolloutStage.COMPLETED) return;
		if (record.stage === ServiceRolloutStage.FAILED) {
			throw SERVICE_ERRORS.rolloutFailed(record.failure);
		}
		await this.records.takeOver(record);
		return this.settling(record, run, async () => {
			if (
				record.stage === ServiceRolloutStage.RESTORING ||
				(record.stage === ServiceRolloutStage.STARTING &&
					record.recoveries > SERVICE_ROLLOUT_MAXIMUM_RECOVERIES)
			) {
				const failure = SERVICE_ERRORS.rolloutFailed(record.failure);
				await this.undo.abandon(service, record, run, failure);
				throw failure;
			}
			await run.log([SERVICE_ROLLOUT_LOG.resuming]);
			const target = await this.target(service, release, {
				...run,
				deploymentId: record.deploymentId,
			});
			const live = await this.workloads.live(service.id);
			const created = live.filter(
				({ id }) => !record.previousWorkloadIds.includes(id)
			);
			const previous = await this.workloads.byIds(record.previousWorkloadIds);
			return this.proceed({ ...target, record, previous, created });
		});
	}

	async settle(
		service: Service,
		record: ServiceRollout,
		run: RolloutRun
	): Promise<boolean> {
		const release = this.records.release(service, record);
		const unwanted =
			record.stage === ServiceRolloutStage.STARTING &&
			record.deploymentId !== null;
		try {
			if (release && !unwanted) {
				await this.resume(service, record, release, run);
				return true;
			}
			await this.records.takeOver(record);
			const failure = SERVICE_ERRORS.rolloutFailed(record.failure);
			await this.settling(record, run, async () => {
				await this.undo.abandon(service, record, run, failure);
				throw failure;
			});
		} catch (error) {
			if (isDeploymentResumable(error, run.interruption)) throw error;
			this.logger.warn(
				`The interrupted rollout of service ${service.id} ended without a new version: ${errorMessage(error)}`
			);
		}
		return false;
	}

	private async target(
		service: Service,
		release: ServiceRelease,
		run: RolloutRun
	): Promise<RolloutTarget> {
		const placement = await this.placements.resolve(service);
		await this.placements.assertGpuReachable(
			service,
			placement,
			release.resources
		);
		const { volume: dataVolume, created: dataVolumeCreated } =
			await this.dataVolumes.ensure(service, release.pod);
		const live = await this.workloads.live(service.id);
		return {
			service,
			release,
			placement,
			plan: {
				owner: serviceOwner(service.id),
				pod: release.pod,
				env: release.env,
				resources: release.resources,
				registries: release.registries,
				placement,
				dataVolume,
				deploymentId: run.deploymentId ?? live[0]?.deploymentId ?? null,
			},
			dataVolume,
			dataVolumeCreated,
			dataMove: await this.dataVolumes.planMove(
				dataVolume,
				placement,
				live.some(wasDisplaced)
			),
			replicas: dataVolume ? 1 : release.replicas,
			run,
		};
	}

	private async settling<Result>(
		record: ServiceRollout,
		run: RolloutRun,
		work: () => Promise<Result>
	): Promise<Result> {
		try {
			return await work();
		} catch (error) {
			if (
				!isDeploymentResumable(error, run.interruption) &&
				!canRestoreAgain(record) &&
				!canFinishLater(record)
			) {
				await this.records.advance(record, {
					stage: ServiceRolloutStage.FAILED,
					failure: failureOf(run, error),
					encryptedPrevious: null,
				});
			}
			throw error;
		}
	}

	private async proceed(rollout: Rollout): Promise<void> {
		const { record, run } = rollout;
		const launched =
			record.stage === ServiceRolloutStage.ROUTED
				? rollout.created
				: await this.launchNew(rollout);
		await this.records.advance(record, { stage: ServiceRolloutStage.ROUTED });
		try {
			await this.finish(rollout, launched[0]?.machineId ?? null);
		} catch (error) {
			if (
				isDeploymentResumable(error, run.interruption) ||
				!canFinishLater(record)
			) {
				throw error;
			}
			this.logger.warn(
				`Service ${rollout.service.id} runs its new version, but its rollout is not finished: ${errorMessage(error)}`
			);
			await run.log([
				SERVICE_ROLLOUT_LOG.finishedLater(deploymentErrorMessage(error)),
			]);
		}
	}

	private async finish(
		{ service, release, placement, previous, record, run }: Rollout,
		machineId: string | null
	): Promise<void> {
		await this.configurations.recordDeployed(service, release, {
			target: placement.target,
			machineId,
		});
		if (record.strategy === ServiceRolloutStrategy.ROLLING) {
			await run.log([SERVICE_ROLLOUT_LOG.drainingPrevious]);
			await Promise.all([
				this.routing.retiring(service, previous, run.interruption),
				this.network.awaitNamesMoved(service, run.interruption),
			]);
			await run.log([SERVICE_ROLLOUT_LOG.stoppingPrevious(previous.length)]);
			await this.lifecycle.destroy(previous, run.interruption);
			await run.log([SERVICE_ROLLOUT_LOG.previousStopped]);
		}
		if (!release.started) {
			await this.lifecycle.stop(service.id, run.interruption);
		}
		await this.records.advance(record, {
			stage: ServiceRolloutStage.COMPLETED,
			encryptedPrevious: null,
		});
	}

	private async launchNew(rollout: Rollout): Promise<readonly Workload[]> {
		if (rollout.record.strategy === ServiceRolloutStrategy.ROLLING) {
			const alongside = await this.launches.startAlongside(rollout);
			if (alongside) return alongside;
			await this.records.advance(rollout.record, {
				strategy: ServiceRolloutStrategy.RECREATE,
			});
		}
		return this.replace(rollout);
	}

	private async replace(rollout: Rollout): Promise<readonly Workload[]> {
		const { service, previous, created, record, run } = rollout;
		await run.log([SERVICE_ROLLOUT_LOG.recreate]);
		if (previous.length === 0) {
			return this.launches.startNew(
				created.length > 0
					? rollout
					: await this.replacements.moveData(
							await this.replacements.choosePlacement(rollout)
						)
			);
		}
		try {
			if (created.length > 0) return await this.launches.startNew(rollout);
			const settled = await this.replacements.choosePlacement(rollout);
			await this.replacements.stopPrevious(settled);
			await this.replacements.saveData(settled);
			return await this.launches.startNew(
				await this.replacements.moveData(settled)
			);
		} catch (error) {
			if (!isDeploymentResumable(error, run.interruption)) {
				await this.undo.abandon(service, record, run, error);
			}
			throw error;
		}
	}
}

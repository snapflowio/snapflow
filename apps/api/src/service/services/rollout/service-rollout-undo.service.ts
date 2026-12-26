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
import { errorMessage } from '../../../common/utils/error/error.util';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import { WorkloadAbuseHoldException } from '../../../workload/exceptions/workload-abuse-hold.exception';
import {
	DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
	SERVICE_ROLLOUT_LOG,
} from '../../constants/service.constants';
import type { Service } from '../../entities/service.entity';
import type { ServiceRollout } from '../../entities/service-rollout.entity';
import { ServiceRolloutStage } from '../../enums/service-rollout-stage.enum';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { wasDataNeverStarted } from '../../queries/unused-data-volume.query';
import type {
	RolloutRun,
	RolloutTarget,
} from '../../types/service-rollout.types';
import {
	canRestoreAgain,
	failureOf,
} from '../../utils/rollout/rollout-failure.util';
import { ServiceDataCheckpointService } from '../data/service-data-checkpoint.service';
import { ServiceDataVolumeService } from '../data/service-data-volume.service';
import { ServiceReadinessService } from '../runtime/service-readiness.service';
import { ServiceReplicaService } from '../runtime/service-replica.service';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceWorkloadService } from '../runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';
import { ServiceRolloutRecordService } from './service-rollout-record.service';

@Injectable()
export class ServiceRolloutUndoService {
	private readonly logger = new Logger(ServiceRolloutUndoService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloads: ServiceWorkloadService,
		private readonly replicas: ServiceReplicaService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly readiness: ServiceReadinessService,
		private readonly records: ServiceRolloutRecordService,
		private readonly dataVolumes: ServiceDataVolumeService,
		private readonly dataCheckpoints: ServiceDataCheckpointService,
		private readonly routing: ServiceRoutingNotifier
	) {}

	async abandon(
		service: Service,
		record: ServiceRollout,
		run: RolloutRun,
		failure: unknown
	): Promise<void> {
		if (
			record.stage !== ServiceRolloutStage.RESTORING &&
			(await this.workloads.areLive(service.id, record.previousWorkloadIds))
		) {
			await this.dropCreated(service, record, run);
			return;
		}
		const version = this.records.previous(service, record);
		if (!version) {
			await this.dropCreated(service, record, run);
			await run.log([SERVICE_ROLLOUT_LOG.previousNotRestorable]);
			return;
		}
		await this.records.advance(record, {
			stage: ServiceRolloutStage.RESTORING,
			failure: failureOf(run, failure),
		});
		try {
			await run.log([SERVICE_ROLLOUT_LOG.restoringPrevious]);
			const { dataVolumeId, machineId } = version;
			await this.lifecycle.releaseAll(
				service.id,
				dataVolumeId,
				DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
				run.interruption
			);
			if (dataVolumeId) {
				await this.dataCheckpoints.restore(record, dataVolumeId, machineId, {
					signal: run.interruption,
					log: run.log,
				});
			}
			const restored = await this.replicas.restore(
				service,
				version,
				(manager) => this.records.assertHeld(manager, record)
			);
			await this.readiness.awaitReady(restored, version.pod, run.interruption);
			await this.routing.released(service, restored, run.interruption);
			if (!version.started) {
				await this.lifecycle.stop(service.id, run.interruption);
			}
			await this.records.advance(record, {
				stage: ServiceRolloutStage.FAILED,
				encryptedPrevious: null,
			});
			await run.log([SERVICE_ROLLOUT_LOG.previousRestored]);
		} catch (error) {
			if (isDeploymentResumable(error, run.interruption)) throw error;
			if (error instanceof WorkloadAbuseHoldException) {
				await this.records.advance(record, { encryptedPrevious: null });
			}
			await run.log([
				SERVICE_ROLLOUT_LOG.restoreFailed(errorMessage(error)),
				...(canRestoreAgain(record)
					? [SERVICE_ROLLOUT_LOG.restoreRetried]
					: []),
			]);
			throw SERVICE_ERRORS.previousNotRestored(
				failureOf(run, failure),
				errorMessage(error)
			);
		}
	}

	private async dropCreated(
		service: Service,
		record: ServiceRollout,
		{ interruption }: RolloutRun
	): Promise<void> {
		await this.records.confirmHeld(record);
		const live = await this.workloads.live(service.id);
		await this.lifecycle.destroy(
			live.filter(({ id }) => !record.previousWorkloadIds.includes(id)),
			interruption
		);
	}

	async discardUnusedData(
		{ service, dataVolume, dataVolumeCreated, run }: RolloutTarget,
		{ stage, previousWorkloadIds }: ServiceRollout
	): Promise<void> {
		if (
			!dataVolume ||
			!dataVolumeCreated ||
			stage !== ServiceRolloutStage.FAILED ||
			previousWorkloadIds.length > 0
		) {
			return;
		}
		try {
			const manager = this.entityManager.fork();
			if (!(await wasDataNeverStarted(manager, dataVolume))) return;
			await this.lifecycle.releaseAll(
				service.id,
				dataVolume.id,
				DEPLOYMENT_READINESS_TIMEOUT_SECONDS,
				run.interruption
			);
			await this.dataVolumes.discard(service);
			await run.log([SERVICE_ROLLOUT_LOG.unusedDataDiscarded]);
		} catch (error) {
			this.logger.warn(
				`The unused data volume of service ${service.id} could not be discarded: ${errorMessage(error)}`
			);
		}
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DeploymentCommandPhase } from '../../../deployment/enums/deployment-command-phase.enum';
import { isDeploymentResumable } from '../../../deployment/utils/deployment-resumption.util';
import { placementFailure } from '../../../environment/utils/placement-failure.util';
import { isCapacityError } from '../../../placement/utils/capacity-error.util';
import { waitForRoom } from '../../../placement/utils/room-wait.util';
import type { Workload } from '../../../workload/entities/workload.entity';
import { DEPLOYMENT_COMMAND_LOG } from '../../constants/deployment-command.constants';
import {
	SERVICE_ROLLOUT_LOG,
	SERVICE_ROLLOUT_ROOM_WAIT_MINUTES,
} from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { Rollout } from '../../types/service-rollout.types';
import { isQuotaError } from '../../utils/quota-error.util';
import { podImages } from '../../utils/rollout/service-release.util';
import { ServiceImageDownloadService } from '../data/service-image-download.service';
import { ServiceReadinessService } from '../runtime/service-readiness.service';
import { ServiceReplicaService } from '../runtime/service-replica.service';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceWorkloadLifecycleService } from '../runtime/service-workload-lifecycle.service';
import { ServiceDeploymentCommandService } from './service-deployment-command.service';
import { ServiceRolloutRecordService } from './service-rollout-record.service';

@Injectable()
export class ServiceRolloutLaunchService {
	constructor(
		private readonly replicas: ServiceReplicaService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly readiness: ServiceReadinessService,
		private readonly records: ServiceRolloutRecordService,
		private readonly commands: ServiceDeploymentCommandService,
		private readonly images: ServiceImageDownloadService,
		private readonly routing: ServiceRoutingNotifier
	) {}

	async startAlongside(rollout: Rollout): Promise<readonly Workload[] | null> {
		const { run } = rollout;
		await run.log([SERVICE_ROLLOUT_LOG.rolling]);
		let created: readonly Workload[];
		try {
			created = await this.createReplicas(rollout);
		} catch (error) {
			if (!isCapacityError(error) && !isQuotaError(error)) throw error;
			await run.log([SERVICE_ROLLOUT_LOG.rollingFallback]);
			return null;
		}
		return this.launch(rollout, created);
	}

	async startNew(rollout: Rollout): Promise<readonly Workload[]> {
		const created = await waitForRoom(rollout.run, {
			reserve: () => this.createReplicas(rollout),
			noRoom: (error) => error,
			minutes: SERVICE_ROLLOUT_ROOM_WAIT_MINUTES,
			isFull: isQuotaError,
		}).catch((error: unknown) => {
			throw placementFailure(error, rollout.plan.placement);
		});
		return this.launch(rollout, created);
	}

	private async createReplicas({
		service,
		replicas,
		plan,
		created,
		record,
	}: Rollout): Promise<readonly Workload[]> {
		if (created.length > 0) return created;
		return this.replicas.create(service, replicas, plan, (manager) =>
			this.records.assertHeld(manager, record)
		);
	}

	private async launch(
		rollout: Rollout,
		created: readonly Workload[]
	): Promise<readonly Workload[]> {
		const { service, release, record, run } = rollout;
		try {
			const [first] = created;
			if (first?.machineId) {
				await run.log([
					SERVICE_ROLLOUT_LOG.placed(created.length, first.machineId),
				]);
				const missing = await this.images.missing(
					first.machineId,
					podImages(release.pod)
				);
				await run.log(missing.map(SERVICE_ROLLOUT_LOG.downloadingImage));
			}
			await this.runPreDeploy(rollout, created);
			await run.log([SERVICE_ROLLOUT_LOG.waitingReady]);
			await this.readiness.awaitNewReady(created, release.pod, run);
			await run.log([SERVICE_ROLLOUT_LOG.ready, SERVICE_ROLLOUT_LOG.routing]);
			await this.routing.released(service, created, run.signal);
			await run.log([SERVICE_ROLLOUT_LOG.routed]);
			return created;
		} catch (error) {
			if (!isDeploymentResumable(error, run.interruption)) {
				await this.records.confirmHeld(record);
				await this.lifecycle.destroy(created, run.interruption);
			}
			throw error;
		}
	}

	private async runPreDeploy(
		{ release, plan, record, run }: Rollout,
		[first]: readonly Workload[]
	): Promise<void> {
		const { preDeploy } = release.commands;
		if (!run.deploymentId || !preDeploy || !first) return;
		const failure = await this.commands.run({
			deploymentId: run.deploymentId,
			phase: DeploymentCommandPhase.PRE_DEPLOY,
			command: preDeploy,
			release,
			workloadId: first.id,
			signal: run.signal,
			interruption: run.interruption,
			log: (lines) => run.log(lines),
			assertHeld: (manager) => this.records.assertHeld(manager, record),
		});
		if (failure === null) return;
		if (plan.dataVolume) await run.log([DEPLOYMENT_COMMAND_LOG.dataKept]);
		throw SERVICE_ERRORS.preDeployCommandFailed(failure);
	}
}

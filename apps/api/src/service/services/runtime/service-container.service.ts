/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { WorkloadContainerService } from '../../../workload/services/runtime/workload-container.service';
import type { ServiceContainersDto } from '../../dto/service-container.dto';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { ServiceWorkloadService } from './service-workload.service';
import { ServiceWorkloadLifecycleService } from './service-workload-lifecycle.service';

const CONTAINER_RESTART_UNANSWERED = 'the machine did not answer in time.';

@Injectable()
export class ServiceContainerService {
	constructor(
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: ServiceWorkloadLifecycleService,
		private readonly containers: WorkloadContainerService
	) {}

	async list(serviceId: string): Promise<ServiceContainersDto> {
		const live = await this.workloads.live(serviceId);
		const statuses = await this.containers.statuses(live.map(({ id }) => id));
		return {
			containers: live.flatMap((workload) =>
				(statuses.get(workload.id) ?? []).map((status) => ({
					workloadId: workload.id,
					replicaIndex: workload.replicaIndex,
					...status,
				}))
			),
		};
	}

	async restart(
		serviceId: string,
		workloadId: string,
		container: string
	): Promise<void> {
		await this.lifecycle.assertNotRestoring(serviceId);
		const running = await this.running(serviceId);
		if (!running.some(({ id }) => id === workloadId)) {
			throw SERVICE_ERRORS.replicaNotRunning();
		}
		const statuses = await this.containers.statuses([workloadId]);
		if (!statuses.get(workloadId)?.some(({ name }) => name === container)) {
			throw SERVICE_ERRORS.containerNotFound(container);
		}
		const restart = await this.containers.restart(workloadId, container);
		if (restart?.status === JobStatus.COMPLETED) return;
		throw SERVICE_ERRORS.containerNotRestarted(
			container,
			restart?.errorMessage || CONTAINER_RESTART_UNANSWERED
		);
	}

	async running(serviceId: string): Promise<Workload[]> {
		const running = (await this.workloads.live(serviceId)).filter(
			({ state }) => state === WorkloadState.STARTED
		);
		if (running.length === 0) throw SERVICE_ERRORS.notRunning();
		return running;
	}
}

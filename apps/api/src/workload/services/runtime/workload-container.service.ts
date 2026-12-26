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
import { DEFAULT_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import type { WorkloadContainerStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { JobService } from '../../../machine-job/services/job.service';
import { JobSettlementService } from '../../../machine-job/services/job-settlement.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadObservedStatus } from '../../entities/workload-observed-status.entity';
import { WorkloadPlacement } from '../../entities/workload-placement.entity';
import { WorkloadNotPlacedException } from '../../exceptions/workload-not-placed.exception';

const CONTAINER_RESTART = {
	SETTLEMENT_GRACE_SECONDS: 30,
	ABANDONED_REASON: 'The machine did not restart the container in time',
} as const;

@Injectable()
export class WorkloadContainerService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService,
		private readonly settlements: JobSettlementService
	) {}

	async statuses(
		workloadIds: readonly string[]
	): Promise<Map<string, WorkloadContainerStatus[]>> {
		if (workloadIds.length === 0) return new Map();
		const observed = await this.entityManager
			.fork()
			.find(
				WorkloadObservedStatus,
				{ workloadId: { $in: [...workloadIds] } },
				{ fields: ['workloadId', 'containers'] }
			);
		return new Map(
			observed.map(({ workloadId, containers }) => [workloadId, containers])
		);
	}

	async restart(workloadId: string, container: string): Promise<Job | null> {
		const manager = this.entityManager.fork();
		const placement = await manager.findOne(WorkloadPlacement, {
			workloadId,
			releasedAt: null,
		});
		if (!placement) throw new WorkloadNotPlacedException();
		const stopGraceSeconds = await this.stopGraceSeconds(
			manager,
			workloadId,
			container
		);
		const { id } = await this.jobs.createJob(
			null,
			JobType.RESTART_CONTAINER,
			placement.machineId,
			ResourceType.WORKLOAD,
			workloadId,
			{
				restartContainer: {
					container,
					assignmentGeneration: placement.assignmentGeneration,
				},
			},
			{ assignmentGeneration: placement.assignmentGeneration }
		);
		return this.settlements.settle(id, {
			timeoutSeconds:
				stopGraceSeconds + CONTAINER_RESTART.SETTLEMENT_GRACE_SECONDS,
			abandonReason: CONTAINER_RESTART.ABANDONED_REASON,
		});
	}

	private async stopGraceSeconds(
		manager: EntityManager,
		workloadId: string,
		name: string
	): Promise<number> {
		const { runtimeSpec } = await manager.findOneOrFail(
			Workload,
			{ id: workloadId },
			{ populate: ['runtimeSpec'] }
		);
		const container = runtimeSpec?.pod?.containers.find(
			(candidate) => candidate.name === name
		);
		return (
			container?.workload?.stopGracePeriodSeconds ??
			DEFAULT_WORKLOAD_STOP_GRACE_SECONDS
		);
	}
}

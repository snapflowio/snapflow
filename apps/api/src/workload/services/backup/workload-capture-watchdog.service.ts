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
import { MachineService } from '../../../machine/services/machine.service';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { JobService } from '../../../machine-job/services/job.service';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadState } from '../../enums/workload-state.enum';
import { machineLost } from '../../managers/actions/workload.action';

const SILENT_MACHINE_CAPTURE_FAILURE =
	'The machine of the sandbox went offline before it saved the snapshot. Try again when the machine is back online.';

@Injectable()
export class WorkloadCaptureWatchdogService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly jobs: JobService
	) {}

	async failCaptureOnSilentMachine(workload: Workload): Promise<void> {
		if (workload.state !== WorkloadState.SNAPSHOTTING) return;
		const machine = workload.machineId
			? await this.machineService.findOne(workload.machineId)
			: null;
		if (!machineLost(machine)) return;
		await this.entityManager.transactional(async (manager) => {
			const job = await manager.findOne(Job, {
				type: JobType.SNAPSHOT_WORKLOAD,
				resourceType: ResourceType.WORKLOAD,
				resourceId: workload.id,
				completedAt: null,
			});
			if (!job) return;
			await this.jobs.cancel(manager, job.id, SILENT_MACHINE_CAPTURE_FAILURE);
		});
	}
}

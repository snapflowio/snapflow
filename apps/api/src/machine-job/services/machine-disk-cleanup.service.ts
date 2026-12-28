/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MachineNotFoundException } from '../../machine/exceptions/machine-not-found.exception';
import { lockMachineForUpdate } from '../../machine/utils/machine-lock.util';
import {
	TERMINAL_JOB_STATUSES,
	UNFINISHED_JOB_STATUSES,
} from '../constants/job-execution.constants';
import {
	type LatestMachineDiskCleanupDto,
	type MachineDiskCleanupDto,
	toMachineDiskCleanupDto,
} from '../dto/machine-disk-cleanup.dto';
import { Job } from '../entities/job.entity';
import { JobType } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';
import { JobService } from './job.service';

@Injectable()
export class MachineDiskCleanupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService
	) {}

	async request(machineId: string): Promise<MachineDiskCleanupDto> {
		const job = await this.entityManager.transactional(async (manager) => {
			if (!(await lockMachineForUpdate(manager, machineId))) {
				throw new MachineNotFoundException(machineId);
			}
			const running = await manager.findOne(Job, {
				machineId,
				type: JobType.FREE_DISK_SPACE,
				status: { $in: [...UNFINISHED_JOB_STATUSES] },
			});
			return running ?? this.createCleanup(manager, machineId);
		});
		return toMachineDiskCleanupDto(job, TERMINAL_JOB_STATUSES.has(job.status));
	}

	private createCleanup(
		manager: EntityManager,
		machineId: string
	): Promise<Job> {
		const id = randomUUID();
		return this.jobs.createJob(
			manager,
			JobType.FREE_DISK_SPACE,
			machineId,
			ResourceType.MACHINE,
			id,
			undefined,
			{ id }
		);
	}

	async latest(machineId: string): Promise<LatestMachineDiskCleanupDto> {
		const job = await this.entityManager.findOne(
			Job,
			{ machineId, type: JobType.FREE_DISK_SPACE },
			{ orderBy: { createdAt: 'DESC' } }
		);
		return {
			cleanup: job
				? toMachineDiskCleanupDto(job, TERMINAL_JOB_STATUSES.has(job.status))
				: null,
		};
	}
}

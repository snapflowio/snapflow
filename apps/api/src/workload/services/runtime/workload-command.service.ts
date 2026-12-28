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
import type { WorkloadCommand } from '../../../machine/dto/contract/command-job-payload.dto';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { JobService } from '../../../machine-job/services/job.service';
import { JobCommandCipher } from '../../../machine-job/services/job-command-cipher.service';
import {
	JobObjectStoreService,
	type JobObjectTarget,
} from '../../../machine-job/services/job-object-store.service';
import type {
	StoredJobObject,
	StoredJobPayload,
	StoredJobUpload,
} from '../../../machine-job/types/stored-job-payload.types';
import { Workload } from '../../entities/workload.entity';
import { WorkloadPlacement } from '../../entities/workload-placement.entity';
import { WorkloadNotPlacedException } from '../../exceptions/workload-not-placed.exception';

const COMMAND_JOB_ATTEMPTS = 1;

export interface WorkloadCommandOptions {
	manager?: EntityManager | null;
}

export type JobRecorder = (manager: EntityManager, job: Job) => Promise<void>;

interface PlacedWorkload {
	id: string;
	organizationId: string;
	machineId: string;
	assignmentGeneration: number;
}

type CommandJobType =
	| JobType.RUN_COMMAND
	| JobType.EXEC_TO_OBJECT
	| JobType.EXEC_FROM_OBJECT
	| JobType.ARCHIVE_TO_OBJECT
	| JobType.EXTRACT_FROM_OBJECT;

@Injectable()
export class WorkloadCommandService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobs: JobService,
		private readonly cipher: JobCommandCipher,
		private readonly objects: JobObjectStoreService
	) {}

	async run(
		workloadId: string,
		command: WorkloadCommand,
		options: WorkloadCommandOptions = {}
	): Promise<Job> {
		const workload = await this.placed(workloadId);
		return this.dispatch(workload, options, JobType.RUN_COMMAND, {
			runCommand: {
				command: this.cipher.seal(workload, command),
				assignmentGeneration: workload.assignmentGeneration,
			},
		});
	}

	async execToObject(
		workloadId: string,
		command: WorkloadCommand,
		target: JobObjectTarget,
		gzip: boolean,
		record: JobRecorder
	): Promise<Job> {
		const workload = await this.placed(workloadId);
		return this.upload(target, record, (manager, upload) =>
			this.dispatch(workload, { manager }, JobType.EXEC_TO_OBJECT, {
				execToObject: {
					command: this.cipher.seal(workload, command),
					gzip,
					upload,
					assignmentGeneration: workload.assignmentGeneration,
				},
			})
		);
	}

	async execFromObject(
		workloadId: string,
		command: WorkloadCommand,
		object: StoredJobObject,
		gunzip: boolean,
		options: WorkloadCommandOptions = {}
	): Promise<Job> {
		const workload = await this.placed(workloadId);
		return this.dispatch(workload, options, JobType.EXEC_FROM_OBJECT, {
			execFromObject: {
				command: this.cipher.seal(workload, command),
				gunzip,
				object,
				assignmentGeneration: workload.assignmentGeneration,
			},
		});
	}

	async archiveToObject(
		workloadId: string,
		path: string,
		target: JobObjectTarget,
		quiesce: boolean,
		record: JobRecorder
	): Promise<Job> {
		const workload = await this.placed(workloadId);
		return this.upload(target, record, (manager, upload) =>
			this.dispatch(workload, { manager }, JobType.ARCHIVE_TO_OBJECT, {
				archiveToObject: {
					path,
					quiesce,
					upload,
					assignmentGeneration: workload.assignmentGeneration,
				},
			})
		);
	}

	async extractFromObject(
		workloadId: string,
		path: string,
		object: StoredJobObject,
		options: WorkloadCommandOptions = {}
	): Promise<Job> {
		const workload = await this.placed(workloadId);
		return this.dispatch(workload, options, JobType.EXTRACT_FROM_OBJECT, {
			extractFromObject: {
				path,
				object,
				assignmentGeneration: workload.assignmentGeneration,
			},
		});
	}

	private async upload(
		target: JobObjectTarget,
		record: JobRecorder,
		dispatch: (manager: EntityManager, upload: StoredJobUpload) => Promise<Job>
	): Promise<Job> {
		const upload = await this.objects.start(target);
		try {
			return await this.entityManager.fork().transactional(async (manager) => {
				const job = await dispatch(manager, upload);
				await record(manager, job);
				return job;
			});
		} catch (error) {
			await this.objects.abort(upload);
			throw error;
		}
	}

	private dispatch(
		workload: PlacedWorkload,
		{ manager = null }: WorkloadCommandOptions,
		type: CommandJobType,
		payload: StoredJobPayload
	): Promise<Job> {
		return this.jobs.createJob(
			manager,
			type,
			workload.machineId,
			ResourceType.WORKLOAD,
			workload.id,
			payload,
			{
				assignmentGeneration: workload.assignmentGeneration,
				maxAttempts: COMMAND_JOB_ATTEMPTS,
			}
		);
	}

	private async placed(workloadId: string): Promise<PlacedWorkload> {
		const manager = this.entityManager.fork();
		const [placement, workload] = await Promise.all([
			manager.findOne(WorkloadPlacement, { workloadId, releasedAt: null }),
			manager.findOne(
				Workload,
				{ id: workloadId },
				{ fields: ['id', 'organizationId'] }
			),
		]);
		if (!placement || !workload) throw new WorkloadNotPlacedException();
		return {
			id: workload.id,
			organizationId: workload.organizationId,
			machineId: placement.machineId,
			assignmentGeneration: placement.assignmentGeneration,
		};
	}
}

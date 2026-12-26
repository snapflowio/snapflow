/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { addMinutes } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { UNFINISHED_JOB_STATUSES } from '../../machine-job/constants/job-execution.constants';
import { Job } from '../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobService } from '../../machine-job/services/job.service';
import {
	DEPLOYMENT_RUN_FAILED_REASON,
	DEPLOYMENT_RUN_INTERRUPTED_REASON,
	DEPLOYMENT_RUN_NOT_STARTED_REASON,
	DEPLOYMENT_RUN_START_MINUTES,
	DEPLOYMENT_RUN_SUCCEEDED_LINE,
	DEPLOYMENT_RUN_SUPERSEDED_REASON,
} from '../constants/deployment.constants';
import { Deployment } from '../entities/deployment.entity';
import { unstartedRunIds } from '../queries/unstarted-run.query';
import type { DeploymentOwner } from '../types/deployment-owner.types';
import { deploymentOwnerColumns } from '../utils/deployment-owner.util';
import { DeploymentLogService } from './deployment-log.service';
import {
	DeploymentRecordService,
	type DeploymentRecordStart,
} from './deployment-record.service';
import { DeploymentRemovalService } from './deployment-removal.service';

function runFailure(
	job: Pick<Job, 'status' | 'errorMessage' | 'executionResult'>
): string | null {
	if (job.status === JobStatus.COMPLETED) return null;
	return job.executionResult?.errorCode === JobErrorCode.UNKNOWN
		? DEPLOYMENT_RUN_INTERRUPTED_REASON
		: job.errorMessage || DEPLOYMENT_RUN_FAILED_REASON;
}

@Injectable()
export class DeploymentRunService {
	private readonly logger = new Logger(DeploymentRunService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly records: DeploymentRecordService,
		private readonly removal: DeploymentRemovalService,
		private readonly logs: DeploymentLogService,
		private readonly jobs: JobService
	) {}

	async skip(
		manager: EntityManager,
		input: DeploymentRecordStart,
		reason: string
	): Promise<Deployment> {
		const deployment = await this.records.start(manager, input);
		await this.records.finish(
			manager,
			deployment,
			DeploymentStatus.CANCELLED,
			reason
		);
		return deployment;
	}

	async supersede(
		manager: EntityManager,
		owner: DeploymentOwner
	): Promise<void> {
		const running = await manager.find(
			Deployment,
			{ ...deploymentOwnerColumns(owner), status: DeploymentStatus.RUNNING },
			{ lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE }
		);
		for (const deployment of running) {
			if (deployment.machineJobId) {
				await this.jobs.cancel(
					manager,
					deployment.machineJobId,
					DEPLOYMENT_RUN_SUPERSEDED_REASON
				);
			}
			await this.records.finish(
				manager,
				deployment,
				DeploymentStatus.ERROR,
				DEPLOYMENT_RUN_SUPERSEDED_REASON
			);
		}
	}

	async settle(job: Job): Promise<void> {
		const run = { machineJobId: job.id, status: DeploymentStatus.RUNNING };
		const running = await this.entityManager.fork().findOne(Deployment, run);
		if (!running) return;
		const failure = runFailure(job);
		await this.logOutcome(running, failure ?? DEPLOYMENT_RUN_SUCCEEDED_LINE);
		await this.entityManager.fork().transactional(async (manager) => {
			const deployment = await manager.findOne(Deployment, run, {
				lockMode: LockMode.PESSIMISTIC_WRITE,
			});
			if (!deployment) return;
			await this.records.finish(
				manager,
				deployment,
				failure === null ? DeploymentStatus.DONE : DeploymentStatus.ERROR,
				failure
			);
		});
	}

	async expireUnstarted(): Promise<void> {
		const manager = this.entityManager.fork();
		const deadline = addMinutes(
			await databaseNow(manager),
			-DEPLOYMENT_RUN_START_MINUTES
		);
		for (const deploymentId of await unstartedRunIds(manager, deadline)) {
			await this.expire(deploymentId);
		}
	}

	async discard(
		manager: EntityManager,
		owners: readonly DeploymentOwner[],
		reason: string
	): Promise<void> {
		if (owners.length === 0) return;
		const deployments = await manager.find(
			Deployment,
			{ $or: owners.map(deploymentOwnerColumns) },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		for (const { status, machineJobId } of deployments) {
			if (status === DeploymentStatus.RUNNING && machineJobId) {
				await this.jobs.cancel(manager, machineJobId, reason);
			}
		}
		await this.removal.remove(manager, deployments, { withRollbacks: false });
	}

	private expire(deploymentId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const deployment = await manager.findOne(
				Deployment,
				{ id: deploymentId, status: DeploymentStatus.RUNNING },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!deployment) return;
			const job = await this.unfinishedJob(manager, deployment);
			if (deployment.machineJobId && job?.status !== JobStatus.PENDING) return;
			if (job) {
				await this.jobs.cancel(
					manager,
					job.id,
					DEPLOYMENT_RUN_NOT_STARTED_REASON
				);
			}
			await this.records.finish(
				manager,
				deployment,
				DeploymentStatus.ERROR,
				DEPLOYMENT_RUN_NOT_STARTED_REASON
			);
		});
	}

	private async unfinishedJob(
		manager: EntityManager,
		{ machineJobId }: Deployment
	): Promise<Job | null> {
		if (!machineJobId) return null;
		return manager.findOne(
			Job,
			{ id: machineJobId, status: { $in: [...UNFINISHED_JOB_STATUSES] } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}

	private async logOutcome(
		deployment: Deployment,
		outcome: string
	): Promise<void> {
		try {
			await this.logs.append(deployment, [outcome]);
		} catch (error) {
			this.logger.warn(
				`Could not log the outcome of deployment ${deployment.id}: ${errorMessage(error)}`
			);
		}
	}
}

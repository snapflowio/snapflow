/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EntityClass, LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { isServiceReturning } from '../../deployment/queries/service-returning.query';
import type {
	DeploymentRecordService,
	DeploymentRecordStart,
} from '../../deployment/services/deployment-record.service';
import type { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import type {
	CronDispatchTarget,
	CronOccurrence,
} from '../../infra/cron-dispatch/types/cron-dispatch.types';
import { postponeCronOwner } from '../../infra/cron-dispatch/utils/postpone-cron-owner.util';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import type { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import type { Workload } from '../../workload/entities/workload.entity';
import type { JobRecorder } from '../../workload/services/runtime/workload-command.service';
import {
	BACKUP_CATCH_UP_SECONDS,
	BACKUP_REASON,
} from '../constants/backup.constants';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import { BACKUP_ERRORS } from '../exceptions/backup.exception';
import { recordJob } from '../utils/run-job.util';

export interface BackupRun<Backup extends RecurringBackup> {
	backup: Backup;
	workload: Workload;
	deployment: Deployment;
}

export abstract class RecurringBackupRunService<Backup extends RecurringBackup>
	implements CronDispatchTarget
{
	abstract readonly entity: EntityClass<Backup>;
	readonly catchUpSeconds = BACKUP_CATCH_UP_SECONDS;

	protected constructor(
		protected readonly entityManager: EntityManager,
		private readonly workloads: ServiceWorkloadService,
		private readonly records: DeploymentRecordService,
		private readonly runs: DeploymentRunService
	) {}

	protected abstract find(
		manager: EntityManager,
		backupId: string
	): Promise<Backup>;

	protected abstract record(backup: Backup): DeploymentRecordStart;

	protected abstract claim(
		manager: EntityManager,
		backup: Backup
	): Promise<boolean>;

	protected abstract dispatch(
		backup: Backup,
		workload: Workload,
		record: JobRecorder
	): Promise<void>;

	async start(
		manager: EntityManager,
		backupId: string,
		{ missed, afterCommit }: CronOccurrence
	): Promise<void> {
		const backup = await this.find(manager, backupId);
		if (missed) {
			await this.runs.skip(manager, this.record(backup), BACKUP_REASON.MISSED);
			return;
		}
		const workload = await this.workloads.ready(backup.serviceId);
		if (!workload) {
			const returning = await isServiceReturning(manager, backup.serviceId);
			if (returning && (await postponeCronOwner(manager, backup))) return;
			await this.runs.skip(
				manager,
				this.record(backup),
				BACKUP_REASON.NOT_RUNNING
			);
			return;
		}
		if (!(await this.claim(manager, backup))) {
			await postponeCronOwner(manager, backup);
			return;
		}
		const deployment = await this.records.start(manager, this.record(backup));
		afterCommit(() => this.launch({ backup, workload, deployment }));
	}

	async recordFailure(
		manager: EntityManager,
		backupId: string,
		reason: string
	): Promise<void> {
		const backup = await this.find(manager, backupId);
		await this.records.finish(
			manager,
			await this.records.start(manager, this.record(backup)),
			DeploymentStatus.ERROR,
			reason
		);
	}

	async begin(
		manager: EntityManager,
		backup: Backup
	): Promise<BackupRun<Backup>> {
		const workload = await this.workloads.ready(backup.serviceId);
		if (!workload) throw SERVICE_ERRORS.notRunning();
		if (!(await this.claim(manager, backup))) {
			throw BACKUP_ERRORS.operationRunning();
		}
		const deployment = await this.records.start(manager, this.record(backup));
		return { backup, workload, deployment };
	}

	async launch({
		backup,
		workload,
		deployment,
	}: BackupRun<Backup>): Promise<Deployment> {
		let launched = deployment;
		try {
			await this.dispatch(backup, workload, async (manager, job) => {
				const running = await findRunning(manager, deployment.id);
				if (!running) throw BACKUP_ERRORS.runEnded();
				await recordJob(manager, running, job);
				launched = running;
			});
		} catch (error) {
			await this.fail(deployment.id, errorMessage(error));
			throw error;
		}
		return launched;
	}

	private fail(deploymentId: string, reason: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const running = await findRunning(manager, deploymentId);
			if (!running) return;
			await this.records.finish(
				manager,
				running,
				DeploymentStatus.ERROR,
				reason
			);
		});
	}
}

function findRunning(
	manager: EntityManager,
	deploymentId: string
): Promise<Deployment | null> {
	return manager.findOne(
		Deployment,
		{ id: deploymentId, status: DeploymentStatus.RUNNING },
		{ lockMode: LockMode.PESSIMISTIC_WRITE }
	);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { recordBackupSuccess } from '../../backup/utils/backup-outcome.util';
import {
	explainFailedRestore,
	runJob,
} from '../../backup/utils/run-failure.util';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import {
	DATABASE_PARTLY_RESTORED_NOTE,
	DATABASE_UNCHANGED_NOTE,
} from '../constants/service-backup.constants';
import { DATABASE_DUMPS } from '../dumps/database-dumps';
import { ServiceBackup } from '../entities/service-backup.entity';
import { DatabaseTargetService } from '../services/database-target.service';
import { ServiceBackupNotifier } from '../services/service-backup-notifier.service';

@Injectable()
export class ServiceBackupRunFinishedListener {
	constructor(
		private readonly notifier: ServiceBackupNotifier,
		private readonly targets: DatabaseTargetService
	) {}

	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const { kind, status, serviceBackupId, serviceId } = deployment;
		if (status !== DeploymentStatus.DONE && status !== DeploymentStatus.ERROR) {
			return;
		}
		if (kind === DeploymentKind.BACKUP && serviceBackupId) {
			await this.backupFinished(manager, serviceBackupId, deployment);
		}
		if (kind === DeploymentKind.RESTORE && serviceId) {
			await this.restoreFinished(manager, serviceId, deployment);
		}
	}

	private async backupFinished(
		manager: EntityManager,
		serviceBackupId: string,
		deployment: Deployment
	): Promise<void> {
		const backup = await manager.findOne(
			ServiceBackup,
			{ id: serviceBackupId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!backup) return;
		if (deployment.status === DeploymentStatus.DONE) {
			await recordBackupSuccess(manager, backup);
		}
		await this.notifier.notify(manager, backup, deployment);
	}

	private async restoreFinished(
		manager: EntityManager,
		serviceId: string,
		deployment: Deployment
	): Promise<void> {
		if (deployment.status === DeploymentStatus.DONE) return;
		const job = await runJob(manager, deployment);
		const engine = await this.targets.engine(
			manager,
			serviceId,
			job?.payload?.execFromObject?.command.container
		);
		const definition = engine && DATABASE_DUMPS[engine];
		explainFailedRestore(deployment, job, {
			unchanged: DATABASE_UNCHANGED_NOTE,
			failed: definition?.failedRestoreNote ?? DATABASE_PARTLY_RESTORED_NOTE,
		});
		await manager.flush();
	}
}

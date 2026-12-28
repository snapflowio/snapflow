/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { lockDeploymentQueue } from '../../deployment/utils/deployment-queue-lock.util';
import { lockRowsForNoKeyUpdate } from '../../infra/database/utils/row-lock.util';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { BACKUP_ERRORS } from '../exceptions/backup.exception';
import { claimServiceData } from './data-operation.util';

export async function claimRestore(
	manager: EntityManager,
	serviceId: string,
	workloadId: string
): Promise<void> {
	await lockDeploymentQueue(manager);
	const deploying = await manager.count(Deployment, {
		queueGroup: serviceId,
		status: DeploymentStatus.RUNNING,
	});
	if (deploying > 0) throw SERVICE_ERRORS.rolloutInProgress();
	if (!(await claimServiceData(manager, serviceId))) {
		throw BACKUP_ERRORS.operationRunning();
	}
	const [running] = await lockRowsForNoKeyUpdate(
		manager,
		Workload,
		[workloadId],
		{
			state: WorkloadState.STARTED,
			desiredState: WorkloadDesiredState.STARTED,
		}
	);
	if (!running) throw SERVICE_ERRORS.notRunning();
}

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
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { Deployment } from '../entities/deployment.entity';

export async function isServiceReturning(
	manager: EntityManager,
	serviceId: string
): Promise<boolean> {
	const deploying = await manager.count(Deployment, {
		queueGroup: serviceId,
		status: DeploymentStatus.RUNNING,
	});
	if (deploying > 0) return true;
	const started = await manager.count(Workload, {
		ownerKind: WorkloadOwnerKind.SERVICE,
		ownerId: serviceId,
		desiredState: WorkloadDesiredState.STARTED,
	});
	return started > 0;
}

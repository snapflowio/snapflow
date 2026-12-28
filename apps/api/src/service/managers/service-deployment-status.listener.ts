/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { DEPLOYMENT_SERVICE_STATUS } from '../constants/service.constants';
import { Service } from '../entities/service.entity';
import { ServiceReachability } from '../entities/service-reachability.entity';

@Injectable()
export class ServiceDeploymentStatusListener {
	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const status = DEPLOYMENT_SERVICE_STATUS[deployment.status];
		if (
			deployment.ownerKind !== DeploymentOwnerKind.SERVICE ||
			!deployment.queueGroup ||
			!deployment.serviceId ||
			!status
		) {
			return;
		}
		if (deployment.status === DeploymentStatus.DONE) {
			await manager.nativeDelete(ServiceReachability, {
				serviceId: deployment.serviceId,
			});
		}
		const service = await manager.findOne(Service, {
			id: deployment.serviceId,
		});
		if (!service || service.status === status) return;
		service.status = status;
		await manager.flush();
	}
}

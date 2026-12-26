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
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDeletingEvent } from '../../service/events/service-deleting.event';
import { DEPLOYMENT_SERVICE_DELETED_REASON } from '../constants/deployment.constants';
import { DeploymentRunService } from '../services/deployment-run.service';
import { RollbackRemovalService } from '../services/rollback-removal.service';

@Injectable()
export class DeploymentServiceDeletingListener {
	constructor(
		private readonly runs: DeploymentRunService,
		private readonly rollbacks: RollbackRemovalService
	) {}

	@OnAsyncEvent({ event: ServiceEvents.DELETING })
	async handleServiceDeleting({
		manager,
		service,
	}: ServiceDeletingEvent): Promise<void> {
		await this.rollbacks.remove(manager, { serviceId: service.id });
		await this.runs.discard(
			manager,
			[{ kind: DeploymentOwnerKind.SERVICE, id: service.id }],
			DEPLOYMENT_SERVICE_DELETED_REASON
		);
	}
}

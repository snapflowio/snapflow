/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { DEPLOYMENT_SERVICE_STATUS } from '../../service/constants/service.constants';
import { PreviewDeployment } from '../entities/preview-deployment.entity';

@Injectable()
export class PreviewDeploymentStatusListener {
	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const status = DEPLOYMENT_SERVICE_STATUS[deployment.status];
		if (!deployment.previewDeploymentId || !status) return;
		await manager.nativeUpdate(
			PreviewDeployment,
			{ id: deployment.previewDeploymentId },
			{ status }
		);
	}
}

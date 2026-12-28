/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { DEPLOYMENT_RUN_FAILED_REASON } from '../../deployment/constants/deployment.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { NOTIFICATION_DASHBOARD_PATH } from '../../notification-channel/constants/notification-channel.constants';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import {
	enqueueNotification,
	notificationKey,
} from '../../notification-channel/utils/notification-outbox.util';
import { notificationServiceFields } from '../../notification-channel/utils/notification-service-fields.util';
import type { Schedule } from '../entities/schedule.entity';

@Injectable()
export class ScheduleNotifier {
	constructor(private readonly config: TypedConfigService) {}

	async notify(
		manager: EntityManager,
		{ id, organizationId, serviceId, name, disabledReason }: Schedule,
		deployment: Deployment
	): Promise<void> {
		const fields = await notificationServiceFields(manager, {
			dashboardUrl: this.config.get('dashboardUrl'),
			organizationId,
			serviceId,
			tab: NOTIFICATION_DASHBOARD_PATH.SCHEDULES_TAB,
		});
		if (!fields) return;
		const succeeded = deployment.status === DeploymentStatus.DONE;
		await enqueueNotification(
			new NotificationTriggeredEvent(
				manager,
				organizationId,
				{
					event: NotificationEvent.SCHEDULE_FAILED,
					...fields,
					scheduleName: name,
					succeeded,
					errorMessage: succeeded
						? null
						: deployment.errorMessage || DEPLOYMENT_RUN_FAILED_REASON,
					disabledReason: succeeded ? null : disabledReason,
				},
				notificationKey(id, deployment.id)
			)
		);
	}
}

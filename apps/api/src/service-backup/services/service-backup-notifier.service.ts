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
import { Database } from '../../database/entities/database.entity';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import { notificationServiceSubject } from '../../notification-channel/queries/notification-service-subject.query';
import {
	enqueueNotification,
	notificationKey,
} from '../../notification-channel/utils/notification-outbox.util';
import type { ServiceBackup } from '../entities/service-backup.entity';

@Injectable()
export class ServiceBackupNotifier {
	async notify(
		manager: EntityManager,
		{ id, organizationId, serviceId, databaseName, engine }: ServiceBackup,
		deployment: Deployment
	): Promise<void> {
		const subject = await notificationServiceSubject(manager, serviceId);
		const databaseType =
			engine ??
			(await manager.findOne(Database, { service: serviceId }))?.engine;
		if (!subject || !databaseType) return;
		await enqueueNotification(
			new NotificationTriggeredEvent(
				manager,
				organizationId,
				{
					event: NotificationEvent.DATABASE_BACKUP,
					projectName: subject.projectName,
					applicationName: subject.serviceName,
					databaseType,
					databaseName,
					succeeded: deployment.status === DeploymentStatus.DONE,
					errorMessage: deployment.errorMessage,
				},
				notificationKey(id, deployment.id)
			)
		);
	}
}

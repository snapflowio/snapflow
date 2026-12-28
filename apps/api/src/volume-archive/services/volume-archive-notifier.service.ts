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
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { Job } from '../../machine-job/entities/job.entity';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import { notificationServiceSubject } from '../../notification-channel/queries/notification-service-subject.query';
import {
	enqueueNotification,
	notificationKey,
} from '../../notification-channel/utils/notification-outbox.util';
import type { VolumeArchive } from '../entities/volume-archive.entity';

@Injectable()
export class VolumeArchiveNotifier {
	async notify(
		manager: EntityManager,
		{ id, organizationId, serviceId, volumeName }: VolumeArchive,
		deployment: Deployment,
		job: Job | null
	): Promise<void> {
		const subject = await notificationServiceSubject(manager, serviceId);
		if (!subject) return;
		const receipt = job?.resultMetadata?.archiveToObject;
		await enqueueNotification(
			new NotificationTriggeredEvent(
				manager,
				organizationId,
				{
					event: NotificationEvent.VOLUME_BACKUP,
					projectName: subject.projectName,
					applicationName: subject.serviceName,
					serviceType: subject.serviceKind,
					volumeName,
					backupSize: receipt ? formatBytes(receipt.sizeBytes) : null,
					succeeded: deployment.status === DeploymentStatus.DONE,
					errorMessage: deployment.errorMessage,
				},
				notificationKey(id, deployment.id)
			)
		);
	}
}

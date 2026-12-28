/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { Schedule } from '../../schedule/entities/schedule.entity';
import { ServiceBackup } from '../../service-backup/entities/service-backup.entity';
import { VolumeArchive } from '../../volume-archive/entities/volume-archive.entity';
import { WebhookEventType } from '../enums/webhook-event-type.enum';
import type { WebhookPublication } from '../types/webhook-payload.types';
import { onceWebhook } from './resource-webhook.util';

interface RunOwner {
	id: string;
	serviceId: string;
}

interface RunWebhook {
	owner: EntityClass<RunOwner>;
	ownerColumn: 'serviceBackupId' | 'volumeArchiveId' | 'scheduleId';
	eventTypes: Partial<Record<DeploymentStatus, WebhookEventType>>;
}

const RUN_WEBHOOKS: Partial<Record<DeploymentKind, RunWebhook>> = {
	[DeploymentKind.BACKUP]: {
		owner: ServiceBackup,
		ownerColumn: 'serviceBackupId',
		eventTypes: {
			[DeploymentStatus.DONE]: WebhookEventType.BACKUP_SUCCEEDED,
			[DeploymentStatus.ERROR]: WebhookEventType.BACKUP_FAILED,
		},
	},
	[DeploymentKind.VOLUME_ARCHIVE]: {
		owner: VolumeArchive,
		ownerColumn: 'volumeArchiveId',
		eventTypes: {
			[DeploymentStatus.DONE]: WebhookEventType.VOLUME_ARCHIVE_SUCCEEDED,
			[DeploymentStatus.ERROR]: WebhookEventType.VOLUME_ARCHIVE_FAILED,
		},
	},
	[DeploymentKind.SCHEDULE]: {
		owner: Schedule,
		ownerColumn: 'scheduleId',
		eventTypes: {
			[DeploymentStatus.DONE]: WebhookEventType.SCHEDULE_SUCCEEDED,
			[DeploymentStatus.ERROR]: WebhookEventType.SCHEDULE_FAILED,
		},
	},
};

export async function runWebhook(
	manager: EntityManager,
	deployment: Deployment
): Promise<WebhookPublication | null> {
	const run = RUN_WEBHOOKS[deployment.kind];
	const type = run?.eventTypes[deployment.status];
	const ownerId = run && deployment[run.ownerColumn];
	if (!type || !ownerId) return null;
	const owner = await manager.findOne(
		run.owner,
		{ id: ownerId },
		{ fields: ['serviceId'] }
	);
	if (!owner) return null;
	return onceWebhook({
		organizationId: deployment.organizationId,
		type,
		resourceId: deployment.id,
		data: {
			deploymentId: deployment.id,
			organizationId: deployment.organizationId,
			serviceId: owner.serviceId,
			[run.ownerColumn]: ownerId,
			title: deployment.title,
			errorMessage: deployment.errorMessage,
		},
	});
}

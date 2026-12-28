/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import type { WebhookPublication } from '../../webhook/types/webhook-payload.types';
import { onceWebhook } from '../../webhook/utils/resource-webhook.util';
import type { Project } from '../entities/project.entity';

function projectData(project: Project) {
	return {
		projectId: project.id,
		organizationId: project.organizationId,
		name: project.name,
	};
}

export function projectCreatedWebhook(project: Project): WebhookPublication {
	return onceWebhook({
		organizationId: project.organizationId,
		type: WebhookEventType.PROJECT_CREATED,
		resourceId: project.id,
		data: projectData(project),
	});
}

export function projectDeletedWebhook(project: Project): WebhookPublication {
	return onceWebhook({
		organizationId: project.organizationId,
		type: WebhookEventType.PROJECT_DELETED,
		resourceId: project.id,
		data: projectData(project),
	});
}

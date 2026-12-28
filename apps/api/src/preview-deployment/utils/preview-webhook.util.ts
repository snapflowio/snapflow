/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import type { WebhookPublication } from '../../webhook/types/webhook-payload.types';
import { onceWebhook } from '../../webhook/utils/resource-webhook.util';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';

export function previewWebhook(
	type:
		| WebhookEventType.PREVIEW_DEPLOYMENT_CREATED
		| WebhookEventType.PREVIEW_DEPLOYMENT_DELETED,
	preview: PreviewDeployment
): WebhookPublication {
	return onceWebhook({
		organizationId: preview.organizationId,
		type,
		resourceId: preview.id,
		data: {
			previewDeploymentId: preview.id,
			organizationId: preview.organizationId,
			serviceId: preview.serviceId,
			appName: preview.appName,
			repository: preview.repository,
			branch: preview.branch,
			commit: preview.commit,
			pullRequestNumber: preview.pullRequestNumber,
			pullRequestUrl: preview.pullRequestUrl,
		},
	});
}

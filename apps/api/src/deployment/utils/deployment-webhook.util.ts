/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	DeploymentKind,
	QUEUED_DEPLOYMENT_KINDS,
} from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DEPLOYMENT_STATUS_WEBHOOK_EVENT } from '../../webhook/constants/webhook-event-mapping.constants';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import { onceWebhook } from '../../webhook/utils/resource-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import type { Deployment } from '../entities/deployment.entity';

const QUEUED_KINDS: ReadonlySet<DeploymentKind> = new Set(
	QUEUED_DEPLOYMENT_KINDS
);

function deploymentWebhookType(deployment: Deployment): WebhookEventType {
	return deployment.kind === DeploymentKind.ROLLBACK &&
		deployment.status === DeploymentStatus.DONE
		? WebhookEventType.DEPLOYMENT_ROLLED_BACK
		: DEPLOYMENT_STATUS_WEBHOOK_EVENT[deployment.status];
}

function deploymentData(deployment: Deployment) {
	return {
		deploymentId: deployment.id,
		organizationId: deployment.organizationId,
		kind: deployment.kind,
		ownerKind: deployment.ownerKind,
		serviceId: deployment.serviceId,
		previewDeploymentId: deployment.previewDeploymentId,
		trigger: deployment.trigger,
		status: deployment.status,
		title: deployment.title,
		errorMessage: deployment.errorMessage,
	};
}

export async function publishDeploymentWebhook(
	manager: EntityManager,
	deployment: Deployment
): Promise<void> {
	if (!QUEUED_KINDS.has(deployment.kind)) return;
	const type = deploymentWebhookType(deployment);
	await publishWebhook(
		manager,
		onceWebhook({
			organizationId: deployment.organizationId,
			type,
			resourceId: deployment.id,
			data: deploymentData(deployment),
		})
	);
}

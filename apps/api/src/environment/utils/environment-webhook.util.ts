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
import type { Environment } from '../entities/environment.entity';

function environmentData(environment: Environment) {
	return {
		environmentId: environment.id,
		projectId: environment.projectId,
		organizationId: environment.organizationId,
		name: environment.name,
		isDefault: environment.isDefault,
	};
}

export function environmentCreatedWebhook(
	environment: Environment
): WebhookPublication {
	return onceWebhook({
		organizationId: environment.organizationId,
		type: WebhookEventType.ENVIRONMENT_CREATED,
		resourceId: environment.id,
		data: environmentData(environment),
	});
}

export function environmentDeletedWebhook(
	environment: Environment
): WebhookPublication {
	return onceWebhook({
		organizationId: environment.organizationId,
		type: WebhookEventType.ENVIRONMENT_DELETED,
		resourceId: environment.id,
		data: environmentData(environment),
	});
}

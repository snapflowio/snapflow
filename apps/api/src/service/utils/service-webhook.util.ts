/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SERVICE_RUNTIME_STATE_WEBHOOK_EVENT } from '../../webhook/constants/webhook-event-mapping.constants';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import type { WebhookPublication } from '../../webhook/types/webhook-payload.types';
import {
	occurrenceWebhook,
	onceWebhook,
} from '../../webhook/utils/resource-webhook.util';
import type { Service } from '../entities/service.entity';

function serviceData(service: Service) {
	return {
		serviceId: service.id,
		environmentId: service.environmentId,
		organizationId: service.organizationId,
		kind: service.kind,
		name: service.name,
		appName: service.appName,
	};
}

export function serviceCreatedWebhook(service: Service): WebhookPublication {
	return onceWebhook({
		organizationId: service.organizationId,
		type: WebhookEventType.SERVICE_CREATED,
		resourceId: service.id,
		data: serviceData(service),
	});
}

export function serviceUpdatedWebhook(service: Service): WebhookPublication {
	return occurrenceWebhook({
		organizationId: service.organizationId,
		type: WebhookEventType.SERVICE_UPDATED,
		resourceId: service.id,
		data: serviceData(service),
	});
}

export function serviceRuntimeStateWebhook(
	service: Service
): WebhookPublication | null {
	const type = SERVICE_RUNTIME_STATE_WEBHOOK_EVENT[service.runtimeState];
	if (!type) return null;
	return occurrenceWebhook({
		organizationId: service.organizationId,
		type,
		resourceId: service.id,
		data: { ...serviceData(service), runtimeState: service.runtimeState },
	});
}

export function serviceDeletedWebhook(service: Service): WebhookPublication {
	return onceWebhook({
		organizationId: service.organizationId,
		type: WebhookEventType.SERVICE_DELETED,
		resourceId: service.id,
		data: serviceData(service),
	});
}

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
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { DEPLOYMENT_ERROR_FALLBACK } from '../../deployment/constants/deployment.constants';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceRuntimeStateChangedEvent } from '../../service/events/service-runtime-state-changed.event';
import { NOTIFICATION_DASHBOARD_PATH } from '../constants/notification-channel.constants';
import { NotificationTriggeredEvent } from '../events/notification-triggered.event';
import type { NotificationPayload } from '../schemas/notification-payload.schema';
import {
	enqueueNotification,
	notificationKey,
} from '../utils/notification-outbox.util';
import {
	type NotificationServiceFields,
	notificationServiceFields,
} from '../utils/notification-service-fields.util';

const NOTIFIED_DEPLOYMENT_KINDS: ReadonlySet<DeploymentKind> = new Set([
	DeploymentKind.DEPLOY,
	DeploymentKind.REDEPLOY,
	DeploymentKind.ROLLBACK,
	DeploymentKind.RELOCATE,
]);

interface ServiceNotification {
	manager: EntityManager;
	organizationId: string;
	serviceId: string;
	occurrence: string;
	tab: string;
	payloadOf: (fields: NotificationServiceFields) => NotificationPayload;
}

function servicePayloadOf(
	state: ServiceRuntimeState,
	crashReason: string | null
): ServiceNotification['payloadOf'] | null {
	switch (state) {
		case ServiceRuntimeState.CRASHED:
			return (fields) => ({
				event: NotificationEvent.SERVICE_CRASHED,
				...fields,
				crashReason,
			});
		case ServiceRuntimeState.DEGRADED:
		case ServiceRuntimeState.UNHEALTHY:
		case ServiceRuntimeState.UNREACHABLE:
		case ServiceRuntimeState.MACHINE_UNAVAILABLE:
			return (fields) => ({
				event: NotificationEvent.SERVICE_UNHEALTHY,
				...fields,
				cause: state,
			});
		default:
			return null;
	}
}

@Injectable()
export class NotificationTriggerListener {
	constructor(private readonly config: TypedConfigService) {}

	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleDeploymentStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		if (
			deployment.ownerKind !== DeploymentOwnerKind.SERVICE ||
			!deployment.serviceId ||
			!NOTIFIED_DEPLOYMENT_KINDS.has(deployment.kind)
		) {
			return;
		}
		const notification = {
			manager,
			organizationId: deployment.organizationId,
			serviceId: deployment.serviceId,
			occurrence: deployment.id,
			tab: NOTIFICATION_DASHBOARD_PATH.DEPLOYMENTS_TAB,
		};
		if (deployment.status === DeploymentStatus.DONE) {
			await this.notifyService({
				...notification,
				payloadOf: (fields) => ({
					event: NotificationEvent.APP_DEPLOY,
					...fields,
				}),
			});
		}
		if (deployment.status === DeploymentStatus.ERROR) {
			await this.notifyService({
				...notification,
				payloadOf: (fields) => ({
					event: NotificationEvent.APP_BUILD_ERROR,
					...fields,
					errorMessage: deployment.errorMessage || DEPLOYMENT_ERROR_FALLBACK,
				}),
			});
		}
	}

	@OnAsyncEvent({ event: ServiceEvents.RUNTIME_STATE_CHANGED })
	async handleServiceRuntimeStateChanged({
		manager,
		service,
		crashReason,
	}: ServiceRuntimeStateChangedEvent): Promise<void> {
		const payloadOf = servicePayloadOf(service.runtimeState, crashReason);
		if (!payloadOf) return;
		await this.notifyService({
			manager,
			organizationId: service.organizationId,
			serviceId: service.id,
			occurrence: String(service.updatedAt.getTime()),
			tab: NOTIFICATION_DASHBOARD_PATH.LOGS_TAB,
			payloadOf,
		});
	}

	private async notifyService(
		notification: ServiceNotification
	): Promise<void> {
		const { manager, organizationId, serviceId } = notification;
		const fields = await notificationServiceFields(manager, {
			dashboardUrl: this.config.get('dashboardUrl'),
			organizationId,
			serviceId,
			tab: notification.tab,
		});
		if (!fields) return;
		await enqueueNotification(
			new NotificationTriggeredEvent(
				manager,
				organizationId,
				notification.payloadOf(fields),
				notificationKey(serviceId, notification.occurrence)
			)
		);
	}
}

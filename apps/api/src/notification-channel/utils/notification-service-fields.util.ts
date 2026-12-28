/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { notificationServiceSubject } from '../queries/notification-service-subject.query';
import type { NotificationPayloadOf } from '../schemas/notification-payload.schema';
import { dashboardLink, serviceTabPath } from './notification-link.util';

export type NotificationServiceFields = Omit<
	NotificationPayloadOf<NotificationEvent.APP_DEPLOY>,
	'event'
>;

export interface NotificationServiceTarget {
	dashboardUrl: string | undefined;
	organizationId: string;
	serviceId: string;
	tab: string;
}

export async function notificationServiceFields(
	manager: EntityManager,
	{ dashboardUrl, organizationId, serviceId, tab }: NotificationServiceTarget
): Promise<NotificationServiceFields | null> {
	const subject = await notificationServiceSubject(manager, serviceId);
	if (!subject) return null;
	return {
		projectName: subject.projectName,
		applicationName: subject.serviceName,
		applicationType: subject.serviceKind,
		environmentName: subject.environmentName,
		link: dashboardLink(dashboardUrl, organizationId, {
			label: subject.serviceName,
			path: serviceTabPath(subject, tab),
		}),
	};
}

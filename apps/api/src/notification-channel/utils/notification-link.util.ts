/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { NoticeAction } from '../../notification/types/notice.types';
import { noticeUrl } from '../../notification/utils/notice-format.util';
import { NOTIFICATION_DASHBOARD_PATH } from '../constants/notification-channel.constants';
import type { NotificationServiceSubject } from '../queries/notification-service-subject.query';

const SERVICE_KIND_SEGMENT: Readonly<Record<ServiceKind, string>> = {
	[ServiceKind.APPLICATION]: 'applications',
	[ServiceKind.COMPOSE]: 'compose',
	[ServiceKind.DATABASE]: 'databases',
};

export function dashboardLink(
	dashboardUrl: string | undefined,
	organizationId: string,
	action: NoticeAction
): string | null {
	return dashboardUrl ? noticeUrl(dashboardUrl, organizationId, action) : null;
}

export function serviceTabPath(
	subject: NotificationServiceSubject,
	tab: string
): string {
	return [
		NOTIFICATION_DASHBOARD_PATH.PROJECTS,
		subject.projectId,
		NOTIFICATION_DASHBOARD_PATH.ENVIRONMENTS,
		subject.environmentId,
		SERVICE_KIND_SEGMENT[subject.serviceKind],
		subject.serviceId,
		tab,
	].join('/');
}

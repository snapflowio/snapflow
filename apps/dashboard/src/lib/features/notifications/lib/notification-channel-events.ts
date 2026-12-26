/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { NotificationEvent } from '@snapflow/api-client';

interface NotificationEventCopy {
	label: string;
	description: string;
}

const NOTIFICATION_EVENT_COPY: Readonly<
	Record<NotificationEvent, NotificationEventCopy>
> = {
	[NotificationEvent.AppDeploy]: {
		label: 'Deployed',
		description: 'A deployment finishes successfully.',
	},
	[NotificationEvent.AppBuildError]: {
		label: 'Deployment failed',
		description: 'A build or rollout fails.',
	},
	[NotificationEvent.ServiceCrashed]: {
		label: 'Service crashed',
		description: 'A running service stops unexpectedly.',
	},
	[NotificationEvent.ServiceUnhealthy]: {
		label: 'Service unhealthy',
		description: 'A service loses replicas or its machine is unavailable.',
	},
	[NotificationEvent.MachineOffline]: {
		label: 'Machine offline',
		description: 'A machine your team hosts goes offline or fails.',
	},
	[NotificationEvent.ServerThreshold]: {
		label: 'Machine threshold',
		description:
			'A machine your team hosts stays above its CPU, memory or disk limit.',
	},
	[NotificationEvent.ScheduleFailed]: {
		label: 'Schedule failed',
		description:
			'A scheduled command starts to fail, is turned off or works again.',
	},
	[NotificationEvent.DatabaseBackup]: {
		label: 'Database backup',
		description: 'A database backup succeeds or fails.',
	},
	[NotificationEvent.VolumeBackup]: {
		label: 'Volume backup',
		description: 'A volume backup succeeds or fails.',
	},
	[NotificationEvent.BackupMissing]: {
		label: 'Backup missing',
		description: 'A backup has not succeeded for too many days.',
	},
	[NotificationEvent.BillingLowBalance]: {
		label: 'Billing problem',
		description:
			'Your balance runs low, a payment fails or workloads stop for missing funds.',
	},
};

export const NOTIFICATION_EVENTS = Object.values(NotificationEvent).map(
	(name) => ({ name, ...NOTIFICATION_EVENT_COPY[name] })
);

export function notificationEventLabel(event: NotificationEvent): string {
	return NOTIFICATION_EVENT_COPY[event].label;
}

export function enabledNotificationEvents(
	channel: Readonly<Record<NotificationEvent, boolean>>
): NotificationEvent[] {
	return NOTIFICATION_EVENTS.map(({ name }) => name).filter(
		(event) => channel[event]
	);
}

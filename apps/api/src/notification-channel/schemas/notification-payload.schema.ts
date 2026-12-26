/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import * as z from 'zod';
import { MachineThresholdMetric } from '../constants/machine-threshold.constants';

export const SERVICE_UNHEALTHY_CAUSES = [
	ServiceRuntimeState.DEGRADED,
	ServiceRuntimeState.UNHEALTHY,
	ServiceRuntimeState.UNREACHABLE,
	ServiceRuntimeState.MACHINE_UNAVAILABLE,
] as const;

export type ServiceUnhealthyCause = (typeof SERVICE_UNHEALTHY_CAUSES)[number];

const noticeAction = z.object({
	label: z.string(),
	path: z.string(),
	search: z.record(z.string(), z.string()).optional(),
});

const organizationNotice = {
	organizationName: z.string(),
	subject: z.string(),
	headline: z.string(),
	detail: z.string(),
	action: noticeAction,
};

const serviceSubject = {
	projectName: z.string(),
	applicationName: z.string(),
	applicationType: z.string(),
	environmentName: z.string(),
	link: z.url().nullable(),
};

const backupOutcome = {
	projectName: z.string(),
	applicationName: z.string(),
	succeeded: z.boolean(),
	errorMessage: z.string().nullable(),
};

export const notificationPayloadSchema = z.discriminatedUnion('event', [
	z.object({
		event: z.literal(NotificationEvent.APP_DEPLOY),
		...serviceSubject,
	}),
	z.object({
		event: z.literal(NotificationEvent.APP_BUILD_ERROR),
		...serviceSubject,
		errorMessage: z.string(),
	}),
	z.object({
		event: z.literal(NotificationEvent.DATABASE_BACKUP),
		...backupOutcome,
		databaseType: z.string(),
		databaseName: z.string(),
	}),
	z.object({
		event: z.literal(NotificationEvent.VOLUME_BACKUP),
		...backupOutcome,
		volumeName: z.string(),
		serviceType: z.string(),
		backupSize: z.string().nullable(),
	}),
	z.object({
		event: z.literal(NotificationEvent.SERVER_THRESHOLD),
		machineName: z.string(),
		type: z.enum(MachineThresholdMetric),
		value: z.number(),
		threshold: z.number(),
		message: z.string(),
		action: noticeAction,
	}),
	z.object({
		event: z.literal(NotificationEvent.SERVICE_CRASHED),
		...serviceSubject,
		crashReason: z.string().nullable(),
	}),
	z.object({
		event: z.literal(NotificationEvent.SERVICE_UNHEALTHY),
		...serviceSubject,
		cause: z.enum(SERVICE_UNHEALTHY_CAUSES),
	}),
	z.object({
		event: z.literal(NotificationEvent.MACHINE_OFFLINE),
		...organizationNotice,
		machineName: z.string(),
	}),
	z.object({
		event: z.literal(NotificationEvent.SCHEDULE_FAILED),
		...serviceSubject,
		scheduleName: z.string(),
		succeeded: z.boolean(),
		errorMessage: z.string().nullable(),
		disabledReason: z.string().nullable(),
	}),
	z.object({
		event: z.literal(NotificationEvent.BACKUP_MISSING),
		...serviceSubject,
		backupName: z.string(),
		days: z.int(),
		lastSucceededAt: z.iso.datetime().nullable(),
	}),
	z.object({
		event: z.literal(NotificationEvent.BILLING_LOW_BALANCE),
		...organizationNotice,
	}),
]);

export type NotificationPayload = z.output<typeof notificationPayloadSchema>;

export type NotificationPayloadOf<Event extends NotificationEvent> = Extract<
	NotificationPayload,
	{ event: Event }
>;

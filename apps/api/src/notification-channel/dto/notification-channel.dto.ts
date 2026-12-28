/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { NOTIFICATION_CHANNEL_LIMITS } from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import { notificationChannelTypeSchema } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import {
	type NotificationChannelConfig,
	notificationChannelConfigSchema,
} from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import * as z from 'zod';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { DeliveryTargetDisabledReason } from '../../delivery/enums/delivery-target-disabled-reason.enum';
import type { NotificationChannel } from '../entities/notification-channel.entity';

const channelName = z
	.string()
	.trim()
	.nonempty()
	.max(NOTIFICATION_CHANNEL_LIMITS.NAME_MAX_LENGTH)
	.meta({ description: 'Channel name', example: 'Deploys to #ops' });

const toggle = (description: string) =>
	z.boolean().meta({ description: `Notify when ${description}` });

const eventTogglesSchema = z.object({
	appDeploy: toggle('a deployment succeeds'),
	appBuildError: toggle('a deployment fails'),
	databaseBackup: toggle('a database backup finishes'),
	volumeBackup: toggle('a volume backup finishes'),
	serverThreshold: toggle(
		'a hosted machine crosses its CPU, memory or disk threshold for several minutes'
	),
	serviceCrashed: toggle('a running service crashes'),
	serviceUnhealthy: toggle(
		'a service loses replicas or the machine it runs on is unavailable'
	),
	machineOffline: toggle('a hosted machine goes offline or fails'),
	scheduleFailed: toggle(
		'a scheduled command starts to fail, is turned off or works again'
	),
	backupMissing: toggle('a backup has not succeeded for too many days'),
	billingLowBalance: toggle(
		'the organization balance runs low, a payment fails or workloads stop for missing funds'
	),
});

type EventToggles = z.output<typeof eventTogglesSchema>;

const optionalToggles = eventTogglesSchema.partial().shape;

export const createNotificationChannelSchema = contract(
	'CreateNotificationChannel',
	z.strictObject({
		name: channelName,
		channel: notificationChannelConfigSchema,
		...optionalToggles,
	})
);

export type CreateNotificationChannelDto = z.output<
	typeof createNotificationChannelSchema
>;

export const updateNotificationChannelSchema = contract(
	'UpdateNotificationChannel',
	z.strictObject({
		name: channelName.optional(),
		channel: notificationChannelConfigSchema.optional().meta({
			description: 'Replaces the channel settings; the type must stay the same',
		}),
		enabled: z.boolean().optional().meta({
			description:
				'Turns the channel on or off; turning it on clears its failure',
		}),
		...optionalToggles,
	})
);

export type UpdateNotificationChannelDto = z.output<
	typeof updateNotificationChannelSchema
>;

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const notificationChannelDisabledReasonSchema = contract(
	'NotificationChannelDisabledReason',
	z.enum(DeliveryTargetDisabledReason)
);

export const notificationChannelSchema = contract(
	'NotificationChannel',
	z.object({
		id: z.string().meta({ description: 'Notification channel ID' }),
		name: channelName,
		type: notificationChannelTypeSchema,
		channel: notificationChannelConfigSchema.nullable().meta({
			description:
				'Channel settings, including its credentials; null without permission to change notification channels',
		}),
		enabled: z.boolean(),
		disabledReason: notificationChannelDisabledReasonSchema.nullable(),
		disabledAt: nullableTimestamp,
		lastSucceededAt: nullableTimestamp,
		...eventTogglesSchema.shape,
		failingSince: nullableTimestamp.meta({
			description:
				'First failed attempt since the last notification that arrived; null while the channel works',
		}),
		lastError: z.string().nullable().meta({
			description:
				'Why the last attempt failed; null without permission to change notification channels',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type NotificationChannelDto = z.input<typeof notificationChannelSchema>;

export function eventTogglesOf(channel: NotificationChannel): EventToggles {
	return {
		appDeploy: channel.appDeploy,
		appBuildError: channel.appBuildError,
		databaseBackup: channel.databaseBackup,
		volumeBackup: channel.volumeBackup,
		serverThreshold: channel.serverThreshold,
		serviceCrashed: channel.serviceCrashed,
		serviceUnhealthy: channel.serviceUnhealthy,
		machineOffline: channel.machineOffline,
		scheduleFailed: channel.scheduleFailed,
		backupMissing: channel.backupMissing,
		billingLowBalance: channel.billingLowBalance,
	};
}

export function toNotificationChannelDto(
	channel: NotificationChannel,
	config: NotificationChannelConfig | null
): NotificationChannelDto {
	return {
		id: channel.id,
		name: channel.name,
		type: channel.type,
		channel: config,
		enabled: channel.enabled,
		disabledReason: channel.disabledReason,
		disabledAt: toIsoStringOrNull(channel.disabledAt),
		lastSucceededAt: toIsoStringOrNull(channel.lastSucceededAt),
		...eventTogglesOf(channel),
		failingSince: toIsoStringOrNull(channel.failingSince),
		lastError: config ? channel.lastError : null,
		createdAt: channel.createdAt.toISOString(),
		updatedAt: channel.updatedAt.toISOString(),
	};
}

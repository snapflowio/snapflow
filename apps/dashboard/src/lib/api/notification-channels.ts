/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateNotificationChannel,
	createNotificationChannel,
	deleteNotificationChannel,
	type NotificationChannel,
	type NotificationDelivery,
	resendNotificationDelivery,
	testNotificationChannel,
	type UpdateNotificationChannel,
	updateNotificationChannel,
} from '@snapflow/api-client';
import {
	listNotificationChannelsOptions,
	listNotificationChannelsQueryKey,
	listNotificationDeliveriesInfiniteOptions,
	listNotificationDeliveriesInfiniteQueryKey,
	listNotificationDeliveryAttemptsOptions,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { CURSOR_PAGE_SIZE } from '#lib/api/client/cursor-pagination.ts';
import { pendingDeliveryRefresh } from '#lib/api/client/pending-delivery.ts';

export interface NotificationChannelChange {
	channel: NotificationChannel;
	body: UpdateNotificationChannel;
}

export function notificationChannelsQueryOptions() {
	return listNotificationChannelsOptions();
}

export function notificationDeliveriesInfiniteQueryOptions(channelId: string) {
	return listNotificationDeliveriesInfiniteOptions({
		path: { channelId },
		query: { limit: CURSOR_PAGE_SIZE },
	});
}

export function notificationDeliveryAttemptsQueryOptions(
	delivery: Pick<NotificationDelivery, 'channelId' | 'id' | 'status'>
) {
	return {
		...listNotificationDeliveryAttemptsOptions({
			path: { channelId: delivery.channelId, deliveryId: delivery.id },
		}),
		refetchInterval: pendingDeliveryRefresh([delivery]),
	};
}

export function resendNotificationDeliveryMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ channelId, id: deliveryId }: NotificationDelivery) =>
			(await resendNotificationDelivery({ path: { channelId, deliveryId } }))
				.data,
		onSuccess: ({ channelId }, _delivery, _result, { client }) =>
			client.invalidateQueries({
				queryKey: listNotificationDeliveriesInfiniteQueryKey({
					path: { channelId },
				}),
			}),
		meta: {
			success: 'Delivery queued for another attempt',
			failure: 'Failed to send the notification again',
		},
	});
}

export function createNotificationChannelMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateNotificationChannel) =>
			(await createNotificationChannel({ body })).data,
		meta: {
			invalidates: [listNotificationChannelsQueryKey()],
			success: 'Notification created',
			failure: 'Failed to create the notification',
		},
	});
}

export function updateNotificationChannelMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ channel, body }: NotificationChannelChange) =>
			(
				await updateNotificationChannel({
					path: { channelId: channel.id },
					body,
				})
			).data,
		meta: {
			invalidates: [listNotificationChannelsQueryKey()],
			success: 'Notification updated',
			failure: 'Failed to update the notification',
		},
	});
}

export function testNotificationChannelMutationOptions() {
	return mutationOptions({
		mutationFn: (channel: NotificationChannel) =>
			testNotificationChannel({ path: { channelId: channel.id } }),
		meta: {
			invalidates: [listNotificationChannelsQueryKey()],
			success: 'Test notification sent',
			failure: 'The test notification could not be delivered',
		},
	});
}

export function deleteNotificationChannelMutationOptions() {
	return mutationOptions({
		mutationFn: async (channel: NotificationChannel) => {
			await deleteNotificationChannel({ path: { channelId: channel.id } });
			return channel;
		},
		meta: {
			invalidates: [listNotificationChannelsQueryKey()],
			success: 'Notification deleted',
			failure: 'Failed to delete the notification',
		},
	});
}

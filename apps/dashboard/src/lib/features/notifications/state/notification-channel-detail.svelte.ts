/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationDelivery } from '@snapflow/api-client';
import {
	createInfiniteQuery,
	createMutation,
	createQuery,
} from '@tanstack/svelte-query';
import {
	cursorPageItems,
	nextCursorPage,
} from '#lib/api/client/cursor-pagination.ts';
import { pendingDeliveryRefresh } from '#lib/api/client/pending-delivery.ts';
import {
	notificationChannelsQueryOptions,
	notificationDeliveriesInfiniteQueryOptions,
	resendNotificationDeliveryMutationOptions,
} from '#lib/api/notification-channels.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { DELIVERY_PARAM } from '#lib/features/deliveries/lib/delivery-display.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Send from '~icons/keyline-icons/send-two-tone';
import { NotificationChannelActions } from './notification-channel-actions.svelte.ts';

function createDeliveriesQuery(
	channelId: () => string,
	enabled: () => boolean
) {
	return createInfiniteQuery(() => ({
		...notificationDeliveriesInfiniteQueryOptions(channelId()),
		initialPageParam: { path: { channelId: channelId() } },
		getNextPageParam: nextCursorPage,
		enabled: enabled(),
		refetchInterval: (query) =>
			pendingDeliveryRefresh(cursorPageItems(query.state.data)),
	}));
}

export class NotificationChannelDetail {
	readonly #channelId: () => string;
	readonly actions = new NotificationChannelActions(
		() => void goto(resolvePath(Path.SETTINGS_NOTIFICATIONS))
	);
	readonly channelsQuery = createQuery(() =>
		notificationChannelsQueryOptions()
	);
	readonly deliveriesQuery: ReturnType<typeof createDeliveriesQuery>;
	readonly resendMutation = createMutation(() =>
		resendNotificationDeliveryMutationOptions()
	);

	readonly channel = $derived(
		this.channelsQuery.data?.find(({ id }) => id === this.#channelId()) ?? null
	);
	readonly deliveries: readonly NotificationDelivery[] = $derived.by(() =>
		cursorPageItems(this.deliveriesQuery.data)
	);
	readonly panel = new OpenRowParam(
		() => this.deliveries,
		(delivery) => delivery.id,
		{ param: DELIVERY_PARAM }
	);
	readonly headerActions = $derived.by((): HeaderAction[] => {
		const { channel } = this;
		if (!channel) return [];
		return [
			{
				id: 'edit',
				label: 'Edit',
				icon: Pen,
				mobileIconOnly: true,
				visible: this.actions.canWrite,
				onSelect: () => this.actions.edit(channel),
			},
			{
				id: 'delete',
				kind: 'delete',
				label: 'Delete',
				visible: this.actions.canDelete,
				onSelect: () => this.actions.confirmDelete(channel),
			},
			{
				id: 'test',
				kind: 'primary',
				label: 'Send test',
				icon: Send,
				visible: this.actions.canWrite,
				pending: this.actions.testMutation.isPending,
				onSelect: () => this.actions.sendTest(channel),
			},
		];
	});

	constructor(channelId: () => string) {
		this.#channelId = channelId;
		this.deliveriesQuery = createDeliveriesQuery(
			channelId,
			() => this.actions.canWrite
		);
	}

	resend = (delivery: NotificationDelivery): void => {
		this.resendMutation.mutate(delivery);
	};
}

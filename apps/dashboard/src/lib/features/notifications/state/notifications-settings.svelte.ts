/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { NotificationChannel } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { notificationChannelsQueryOptions } from '#lib/api/notification-channels.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import { NotificationChannelActions } from './notification-channel-actions.svelte.ts';

export class NotificationsSettings {
	readonly actions = new NotificationChannelActions();
	readonly query = createQuery(() => notificationChannelsQueryOptions());
	readonly channels: readonly NotificationChannel[] = $derived(
		this.query.data ?? []
	);
	readonly create: ResourceCreateAction | undefined = $derived(
		this.actions.canWrite
			? { label: 'Add notification', onSelect: this.actions.create }
			: undefined
	);
}

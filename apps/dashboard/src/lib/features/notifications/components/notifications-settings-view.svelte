<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { NotificationChannel } from '@snapflow/api-client';
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import { resolve } from '$app/paths';

const CHANNEL_ROUTE = '/(app)/(dashboard)/settings/notifications/[channelId]';
const COLUMN_GROW = { name: 2, events: 2, deliveries: 2 } as const;
const COLUMN_WIDTH = { provider: 140 } as const;

function channelHref(channelId: string): string {
	return resolve(CHANNEL_ROUTE, { channelId });
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	targetHealth,
	targetStatusDisplay,
	targetStoppedForFailures,
} from '#lib/features/deliveries/lib/delivery-display.ts';
import { notificationEventsLabel } from '#lib/features/notifications/lib/notification-channel-form.ts';
import { NOTIFICATION_TYPE_SPECS } from '#lib/features/notifications/lib/notification-channel-types.ts';
import { NotificationsSettings } from '#lib/features/notifications/state/notifications-settings.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Bell from '~icons/keyline-icons/bell-two-tone';

const settings = new NotificationsSettings();

const column = resourceColumnHelper<NotificationChannel>();
const columns: ResourceColumnDefs<NotificationChannel> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				href: channelHref(row.original.id),
				tile: { icon: NOTIFICATION_TYPE_SPECS[row.original.type].icon },
			}),
	}),
	column.accessor('type', {
		header: 'Provider',
		meta: { width: COLUMN_WIDTH.provider, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({
				label: NOTIFICATION_TYPE_SPECS[row.original.type].label,
			}),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'events',
		header: 'Events',
		meta: { grow: COLUMN_GROW.events, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({ label: notificationEventsLabel(row.original) }),
	}),
	column.display({
		id: 'deliveries',
		header: 'Deliveries',
		meta: { grow: COLUMN_GROW.deliveries, visibleFrom: 'lg' },
		cell: ({ row }) => resourceTextCell({ label: targetHealth(row.original) }),
	}),
];
</script>

{#snippet statusCell(channel: NotificationChannel)}
	{const status = $derived(targetStatusDisplay(channel))}
	<Badge size="sm" variant={status.tone}>{status.label}</Badge>
{/snippet}

<ResourceListPage
	title="Notifications"
	info="Add your providers to receive notifications, like Discord, Slack, Telegram, Teams and email."
	create={settings.create}
>
	{#each settings.channels as channel (channel.id)}
		{#if targetStoppedForFailures(channel)}
			<Notice
				tone="error"
				announce={false}
				title={`${channel.name} was turned off after repeated failures. Fix it, then enable it.`}
				description={channel.lastError ?? undefined}
			/>
		{:else if channel.enabled && channel.failingSince}
			<Notice
				tone="warning"
				announce={false}
				title={`Notifications have not reached ${channel.name} since ${formatDateTime(channel.failingSince)}`}
				description={channel.lastError ?? undefined}
			/>
		{/if}
	{/each}
	<ResourceRecordTable
		resource="notifications"
		query={settings.query}
		{columns}
		records={settings.channels}
		recordName={({ name }) => name}
		rowActions={settings.actions.rowActions}
		footer={pluralize(settings.channels.length, 'provider')}
		empty={{
			icon: Bell,
			message: 'No notifications yet',
			description: 'Add a channel to receive notifications.',
		}}
		create={settings.create}
		onOpen={(channelId) => void goto(channelHref(channelId))}
	/>
</ResourceListPage>

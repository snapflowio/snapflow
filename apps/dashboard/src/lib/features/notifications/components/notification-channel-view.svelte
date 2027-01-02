<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CHANNEL_LABEL = 'Notification channel';
const NEVER_LABEL = 'Never';
const STOPPED_TITLE =
	'Turned off after repeated failures. Fix the channel, then enable it.';
const RESEND_DISABLED_REASON = 'Enable the channel to send it again';
const NO_EVENTS_LABEL = 'No events';
</script>

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeliveryList from '#lib/features/deliveries/components/delivery-list.svelte';
import {
	targetStatusDisplay,
	targetStoppedForFailures,
} from '#lib/features/deliveries/lib/delivery-display.ts';
import NotificationDeliveryDetails from '#lib/features/notifications/components/notification-delivery-details.svelte';
import {
	enabledNotificationEvents,
	notificationEventLabel,
} from '#lib/features/notifications/lib/notification-channel-events.ts';
import { NOTIFICATION_TYPE_SPECS } from '#lib/features/notifications/lib/notification-channel-types.ts';
import { NotificationChannelDetail } from '#lib/features/notifications/state/notification-channel-detail.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import Bell from '~icons/keyline-icons/bell-two-tone';
import Send from '~icons/keyline-icons/send-two-tone';

let { channelId }: { channelId: string } = $props();

const detail = new NotificationChannelDetail(() => channelId);
const { actions, panel } = detail;
const listCrumb = {
	label: 'Notifications',
	href: resolvePath(Path.SETTINGS_NOTIFICATIONS),
};
</script>

{#snippet deliveriesEmpty()}
	<EmptyState
		icon={Send}
		bordered={false}
		title="No deliveries yet"
		description="Every notification sent to this channel appears here."
	/>
{/snippet}

{#if detail.channel}
	{const channel = $derived(detail.channel)}
	{const spec = $derived(NOTIFICATION_TYPE_SPECS[channel.type])}
	{const badge = $derived(targetStatusDisplay(channel))}
	{const events = $derived(enabledNotificationEvents(channel))}
	<ResourceWorkspace
		breadcrumbs={[
			listCrumb,
			{ label: channel.name, tile: { icon: spec.icon } },
		]}
		title={channel.name}
		query={detail.channelsQuery}
		actions={detail.headerActions}
	>
		{#snippet status()}
			<Badge variant={badge.tone}>{badge.label}</Badge>
		{/snippet}
		{#if targetStoppedForFailures(channel)}
			<Notice
				tone="error"
				title={STOPPED_TITLE}
				description={channel.lastError ?? undefined}
			/>
		{:else if channel.failingSince}
			<Notice
				tone="warning"
				announce={false}
				title="Notifications do not arrive"
				description={channel.lastError ?? undefined}
			/>
		{/if}
		<SectionCard title="Channel" body="flush">
			<SettingsRows>
				<SettingsRow label="Provider">{spec.label}</SettingsRow>
				<SettingsRow label="Enabled">
					{#snippet control(id)}
						<Switch
							{id}
							bind:checked={
								() => channel.enabled,
								(enabled) => {
	if (!actions.updateMutation.isPending) {
		actions.setEnabled(channel, enabled);
	}
}
							}
							disabled={!actions.canWrite}
						/>
					{/snippet}
				</SettingsRow>
				{#if channel.disabledAt}
					<SettingsRow label="Disabled since">
						<Timestamp value={channel.disabledAt} />
					</SettingsRow>
				{/if}
				<SettingsCopyRow
					label="Channel ID"
					value={channel.id}
					copyLabel="Copy channel ID"
				/>
				<SettingsRow label="Last success">
					{#if channel.lastSucceededAt}
						<Timestamp value={channel.lastSucceededAt} />
					{:else}
						<span class="text-(--text-subtle)">{NEVER_LABEL}</span>
					{/if}
				</SettingsRow>
				{#if channel.failingSince}
					<SettingsRow label="Failing since">
						<Timestamp value={channel.failingSince} />
					</SettingsRow>
				{/if}
				<SettingsRow label={`Events (${events.length})`}>
					{#each events as name (name)}
						<Badge size="pill">{notificationEventLabel(name)}</Badge>
					{:else}
						<span class="text-(--text-subtle)">{NO_EVENTS_LABEL}</span>
					{/each}
				</SettingsRow>
			</SettingsRows>
		</SectionCard>
		{#if actions.canWrite}
			<PageSection title="Deliveries">
				<DeliveryList
					query={detail.deliveriesQuery}
					deliveries={detail.deliveries}
					eventLabel={({ event }) => notificationEventLabel(event)}
					selectedId={panel.row?.id ?? null}
					onSelect={panel.open}
					empty={deliveriesEmpty}
				/>
			</PageSection>
		{/if}
	</ResourceWorkspace>
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row ? notificationEventLabel(panel.row.event) : 'Delivery'}
		resourceId={panel.row?.id}
		resourceIdLabel="Copy delivery ID"
		width="wide"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#snippet actions()}
			{#if panel.row}
				{const delivery = $derived(panel.row)}
				<Chip
					variant="secondary"
					size="compact"
					leftIcon={Send}
					loading={detail.resendMutation.isPending}
					disabled={!channel.enabled}
					disabledReason={channel.enabled ? undefined : RESEND_DISABLED_REASON}
					onclick={() => detail.resend(delivery)}
				>
					Send again
				</Chip>
			{/if}
		{/snippet}
		{#if panel.row}
			{#key panel.row.id}
				<NotificationDeliveryDetails delivery={panel.row} />
			{/key}
		{/if}
	</ResourceDetailsPanel>
{:else}
	<ResourceWorkspace breadcrumbs={[listCrumb]} title={CHANNEL_LABEL}>
		<QueryView
			query={detail.channelsQuery}
			errorMessage="Couldn't load this channel"
			loadingMessage="Loading the channel"
		>
			<EmptyState icon={Bell} title="This channel doesn't exist">
				{#snippet actions()}
					<Chip variant="secondary" href={listCrumb.href}>
						Back to notifications
					</Chip>
				{/snippet}
			</EmptyState>
		</QueryView>
	</ResourceWorkspace>
{/if}

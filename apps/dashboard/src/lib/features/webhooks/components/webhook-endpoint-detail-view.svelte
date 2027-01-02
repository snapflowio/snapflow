<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ENDPOINT_LABEL = 'Webhook endpoint';
const NEVER_LABEL = 'Never';
const SECRET_MASK = 'whsec_••••••••';
const SECRET_INFO = 'Shown only once, after creation or rotation.';
const STOPPED_TITLE =
	'Stopped after repeated failures. Fix the endpoint, then enable it.';
const RESEND_DISABLED_REASON = 'Enable the endpoint to send it again';
</script>

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import HeaderPendingBar from '#lib/components/page/header-pending-bar.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import DeliveryList from '#lib/features/deliveries/components/delivery-list.svelte';
import {
	targetStatusDisplay,
	targetStoppedForFailures,
} from '#lib/features/deliveries/lib/delivery-display.ts';
import WebhookDeliveryDetails from '#lib/features/webhooks/components/webhook-delivery-details.svelte';
import {
	DELIVERY_STATUS_FILTER_OPTIONS,
	endpointAddress,
	eventFilterOptions,
	HTTP_CLASS_FILTER_OPTIONS,
} from '#lib/features/webhooks/lib/webhook-display.ts';
import { webhookEventLabel } from '#lib/features/webhooks/lib/webhook-events.ts';
import { WebhookEndpointDetail } from '#lib/features/webhooks/state/webhook-endpoint-detail.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import Send from '~icons/keyline-icons/send-two-tone';
import Webhook from '~icons/keyline-icons/webhook-two-tone';

let { endpointId }: { endpointId: string } = $props();

const detail = new WebhookEndpointDetail(() => endpointId);
const panel = detail.panel;
const listCrumb = {
	label: 'Webhooks',
	href: resolvePath(Path.SETTINGS_WEBHOOKS),
};
</script>

{#snippet deliveriesEmpty()}
	<EmptyState
		icon={Send}
		bordered={false}
		title={detail.filtered
			? 'No deliveries match these filters'
			: 'No deliveries yet'}
	>
		{#snippet actions()}
			{#if detail.filtered}
				<Chip variant="secondary" onclick={detail.clearFilters}>
					Clear filters
				</Chip>
			{/if}
		{/snippet}
	</EmptyState>
{/snippet}

{#snippet deliveryFilters()}
	<ChipDropdown
		size="compact"
		options={DELIVERY_STATUS_FILTER_OPTIONS}
		value={detail.statusFilter}
		onChange={detail.changeStatusFilter}
		matchTriggerWidth={false}
		align="end"
		aria-label="Filter deliveries by status"
	/>
	<ChipDropdown
		size="compact"
		options={HTTP_CLASS_FILTER_OPTIONS}
		value={detail.httpFilter}
		onChange={detail.changeHttpFilter}
		matchTriggerWidth={false}
		align="end"
		aria-label="Filter deliveries by HTTP response"
	/>
	<ChipDropdown
		size="compact"
		options={eventFilterOptions(detail.endpoint?.eventTypes ?? [])}
		value={detail.eventFilter}
		onChange={detail.changeEventFilter}
		matchTriggerWidth={false}
		align="end"
		aria-label="Filter deliveries by event"
	/>
{/snippet}

{#if detail.endpoint}
	{const endpoint = $derived(detail.endpoint)}
	{const name = $derived(
		endpoint.description || endpointAddress(endpoint).host
	)}
	{const badge = $derived(targetStatusDisplay(endpoint))}
	<ResourceWorkspace
		breadcrumbs={[listCrumb, { label: name, tile: { icon: Webhook } }]}
		title={name}
		query={detail.endpointsQuery}
		actions={detail.headerActions}
	>
		{#snippet status()}
			<Badge variant={badge.tone}>{badge.label}</Badge>
		{/snippet}
		{#if targetStoppedForFailures(endpoint)}
			<Notice tone="error" title={STOPPED_TITLE} />
		{/if}
		<SectionCard title="Endpoint" body="flush">
			<SettingsRows>
				<SettingsRow label="URL">
					<span class="min-w-0 break-all font-mono text-xs">
						{endpoint.url}
					</span>
				</SettingsRow>
				<SettingsRow label="Enabled">
					{#snippet control(id)}
						<Switch
							{id}
							bind:checked={
								() => endpoint.enabled,
								(enabled) => {
	if (!detail.actions.updateMutation.isPending) {
		detail.actions.setEnabled(endpoint, enabled);
	}
}
							}
							disabled={!detail.actions.canWrite}
						/>
					{/snippet}
				</SettingsRow>
				<SettingsCopyRow
					label="Endpoint ID"
					value={endpoint.id}
					copyLabel="Copy endpoint ID"
				/>
				<SettingsRow label="Signing secret" info={SECRET_INFO}>
					<span aria-hidden="true" class="font-mono text-xs"
						>{SECRET_MASK}</span
					>
					<span class="sr-only">Hidden</span>
				</SettingsRow>
				<SettingsRow label="Last success">
					{#if endpoint.lastSucceededAt}
						<Timestamp value={endpoint.lastSucceededAt} />
					{:else}
						<span class="text-(--text-subtle)">{NEVER_LABEL}</span>
					{/if}
				</SettingsRow>
				{#if endpoint.failingSince}
					<SettingsRow label="Failing since">
						<Timestamp value={endpoint.failingSince} />
					</SettingsRow>
				{/if}
				{#if endpoint.previousSecretExpiresAt}
					<SettingsRow label="Previous secret until">
						<Timestamp value={endpoint.previousSecretExpiresAt} />
					</SettingsRow>
				{/if}
				<SettingsRow label={`Events (${endpoint.eventTypes.length})`}>
					{#each endpoint.eventTypes as eventType (eventType)}
						<Badge size="pill">{webhookEventLabel(eventType)}</Badge>
					{/each}
				</SettingsRow>
			</SettingsRows>
		</SectionCard>
		<PageSection title="Deliveries">
			<div class="flex flex-wrap items-center gap-2">
				{@render deliveryFilters()}
			</div>
			<DeliveryList
				query={detail.deliveriesQuery}
				deliveries={detail.deliveries}
				eventLabel={({ eventType }) => webhookEventLabel(eventType)}
				selectedId={panel.row?.id ?? null}
				onSelect={panel.open}
				empty={deliveriesEmpty}
			/>
		</PageSection>
	</ResourceWorkspace>
	<HeaderPendingBar pending={detail.deliveriesQuery.isFetching} />
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row ? webhookEventLabel(panel.row.eventType) : 'Delivery'}
		resourceId={panel.row?.messageId}
		resourceIdLabel="Copy webhook-id"
		width="wide"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#snippet actions()}
			{#if detail.actions.canWrite && panel.row}
				{const delivery = $derived(panel.row)}
				<Chip
					variant="secondary"
					size="compact"
					leftIcon={Send}
					loading={detail.resendMutation.isPending}
					disabled={!endpoint.enabled}
					disabledReason={endpoint.enabled ? undefined : RESEND_DISABLED_REASON}
					onclick={() => detail.resend(delivery)}
				>
					Redeliver
				</Chip>
			{/if}
		{/snippet}
		{#if panel.row}
			{#key panel.row.id}
				<WebhookDeliveryDetails delivery={panel.row} />
			{/key}
		{/if}
	</ResourceDetailsPanel>
{:else}
	<ResourceWorkspace breadcrumbs={[listCrumb]} title={ENDPOINT_LABEL}>
		<QueryView
			query={detail.endpointsQuery}
			errorMessage="Couldn't load this endpoint"
			loadingMessage="Loading the endpoint"
		>
			<EmptyState icon={Webhook} title="This endpoint doesn't exist">
				{#snippet actions()}
					<Chip variant="secondary" href={listCrumb.href}>
						Back to webhooks
					</Chip>
				{/snippet}
			</EmptyState>
		</QueryView>
	</ResourceWorkspace>
{/if}

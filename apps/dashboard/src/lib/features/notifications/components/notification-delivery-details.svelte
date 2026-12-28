<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { NotificationDelivery } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { notificationDeliveryAttemptsQueryOptions } from '#lib/api/notification-channels.ts';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import DeliveryDetails from '#lib/features/deliveries/components/delivery-details.svelte';

let { delivery }: { delivery: NotificationDelivery } = $props();

const attemptsQuery = createQuery(() =>
	notificationDeliveryAttemptsQueryOptions({
		channelId: delivery.channelId,
		id: delivery.id,
		status: delivery.status,
	})
);
</script>

<DeliveryDetails {delivery} {attemptsQuery}>
	{#snippet content()}
		<PanelSection title="Message">
			<p class="wrap-break-word font-medium text-sm">{delivery.title}</p>
			{#if delivery.summary}
				<p
					class="wrap-break-word whitespace-pre-wrap text-(--text-secondary) text-sm"
				>
					{delivery.summary}
				</p>
			{/if}
		</PanelSection>
	{/snippet}
</DeliveryDetails>

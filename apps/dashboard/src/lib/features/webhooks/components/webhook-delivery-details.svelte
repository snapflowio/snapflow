<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WebhookDelivery } from '@snapflow/api-client';

const JSON_INDENT = 2;
const KEYBOARD_STOP = 0;
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { webhookDeliveryAttemptsQueryOptions } from '#lib/api/webhooks.ts';
import PanelSection, {
	PANEL_CODE_CLASS,
} from '#lib/components/detail/panel-section.svelte';
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import DeliveryDetails from '#lib/features/deliveries/components/delivery-details.svelte';

let { delivery }: { delivery: WebhookDelivery } = $props();

const attemptsQuery = createQuery(() =>
	webhookDeliveryAttemptsQueryOptions({
		endpointId: delivery.endpointId,
		id: delivery.id,
		status: delivery.status,
	})
);
const payload = $derived(JSON.stringify(delivery.payload, null, JSON_INDENT));
</script>

<DeliveryDetails {delivery} {attemptsQuery}>
	{#snippet content()}
		<PanelSection title="Payload">
			{#snippet action()}
				<CopyCodeButton code={payload} label="Copy payload" />
			{/snippet}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<section
				aria-label="Payload"
				tabindex={KEYBOARD_STOP}
				class={[PANEL_CODE_CLASS, 'max-h-72 focus-visible:focus-ring-inset']}
			>
				<pre>{payload}</pre>
			</section>
		</PanelSection>
	{/snippet}
</DeliveryDetails>

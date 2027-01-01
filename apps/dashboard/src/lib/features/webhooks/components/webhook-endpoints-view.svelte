<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WebhookEndpoint } from '@snapflow/api-client';
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import { endpointAddress } from '#lib/features/webhooks/lib/webhook-display.ts';
import { resolve } from '$app/paths';

const ENDPOINT_DETAIL_ROUTE =
	'/(app)/(dashboard)/settings/webhooks/[endpointId]';
const COLUMN_GROW = { endpoint: 3, events: 1, deliveries: 2 } as const;

function endpointName(endpoint: WebhookEndpoint): string {
	return endpoint.description || endpointAddress(endpoint).host;
}

function endpointHref(endpointId: string): string {
	return resolve(ENDPOINT_DETAIL_ROUTE, { endpointId });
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
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	targetHealth,
	targetStatusDisplay,
} from '#lib/features/deliveries/lib/delivery-display.ts';
import { endpointEvents } from '#lib/features/webhooks/lib/webhook-display.ts';
import { WebhookEndpointsPage } from '#lib/features/webhooks/state/webhook-endpoints-page.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import Webhook from '~icons/keyline-icons/webhook-two-tone';

const page = new WebhookEndpointsPage();

const column = resourceColumnHelper<WebhookEndpoint>();
const columns: ResourceColumnDefs<WebhookEndpoint> = [
	column.accessor('url', {
		header: 'Endpoint',
		meta: { grow: COLUMN_GROW.endpoint },
		cell: ({ row }) =>
			resourceNameCell({
				name: endpointName(row.original),
				href: endpointHref(row.original.id),
				tile: { icon: Webhook },
				secondary: row.original.url,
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
			resourceTextCell({ label: endpointEvents(row.original) }),
	}),
	column.display({
		id: 'deliveries',
		header: 'Deliveries',
		meta: { grow: COLUMN_GROW.deliveries, visibleFrom: 'lg' },
		cell: ({ row }) => resourceTextCell({ label: targetHealth(row.original) }),
	}),
];
</script>

{#snippet statusCell(endpoint: WebhookEndpoint)}
	{const status = $derived(targetStatusDisplay(endpoint))}
	<Badge size="sm" variant={status.tone}>{status.label}</Badge>
{/snippet}

{#snippet documentation()}
	<Chip
		variant="ghost"
		size="compact"
		href={page.docsHref}
		target="_blank"
		rel="noopener noreferrer"
		rightIcon={ArrowUpRight}
	>
		Documentation
	</Chip>
{/snippet}

<ResourceListPage
	title="Webhooks"
	search={page.allEndpoints.length > 0
		? {
				value: page.search.value,
				onChange: (value) => (page.search.value = value),
				placeholder: 'Search webhooks',
			}
		: undefined}
	trailing={documentation}
	create={page.create}
>
	<ResourceRecordTable
		resource="webhook endpoints"
		query={page.endpointsQuery}
		{columns}
		records={page.endpoints}
		recordName={endpointName}
		footer={pluralize(page.endpoints.length, 'endpoint')}
		empty={{
			icon: Webhook,
			message: 'No webhook endpoints yet',
			description: 'Add an endpoint to receive events from Snapflow.',
		}}
		create={page.create}
		search={page.allEndpoints.length > 0 ? page.search.value : undefined}
		onClearSearch={() => (page.search.value = '')}
		onOpen={(endpointId) => void goto(endpointHref(endpointId))}
	/>
</ResourceListPage>

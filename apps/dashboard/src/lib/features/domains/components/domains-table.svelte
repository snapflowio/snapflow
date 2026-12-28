<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Domain } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import {
	BADGE_COLUMN,
	STATUS_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { OwnedDomains } from '#lib/features/domains/state/owned-domains.svelte.ts';

const COLUMN_WIDTH = {
	service: 144,
	route: 160,
	enabled: 96,
	actions: 132,
} as const;

interface DomainsTableProps {
	state: OwnedDomains;
	showService: boolean;
	empty: Snippet;
}
</script>

<script lang="ts">
import { renderComponent, renderSnippet } from '@tanstack/svelte-table';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import DomainHostLink from '#lib/features/domains/components/domain-host-link.svelte';
import DomainRoute from '#lib/features/domains/components/domain-route.svelte';
import DomainStateBadge from '#lib/features/domains/components/domain-state-badge.svelte';

let { state: list, showService, empty }: DomainsTableProps = $props();

const column = resourceColumnHelper<Domain>();
const serviceColumn = column.accessor('serviceName', {
	header: 'Service',
	meta: { width: COLUMN_WIDTH.service, visibleFrom: 'md' },
	cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
});
const columns: ResourceColumnDefs<Domain> = $derived([
	column.accessor('host', {
		header: 'Host',
		meta: { grow: 1 },
		cell: ({ row }) =>
			renderComponent(DomainHostLink, { domain: row.original }),
	}),
	...(showService ? [serviceColumn] : []),
	column.accessor('port', {
		header: 'Path to port',
		meta: { width: COLUMN_WIDTH.route, visibleFrom: 'md' },
		cell: ({ row }) => renderComponent(DomainRoute, { domain: row.original }),
	}),
	column.accessor('https', {
		header: 'Protocol',
		meta: { ...BADGE_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(protocolCell, row.original),
	}),
	column.accessor('verificationState', {
		header: 'Certificate',
		meta: STATUS_COLUMN,
		cell: ({ row }) =>
			renderComponent(DomainStateBadge, { domain: row.original }),
	}),
	column.accessor('enabled', {
		header: 'Enabled',
		meta: { width: COLUMN_WIDTH.enabled },
		cell: ({ row }) => renderSnippet(enabledCell, row.original),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: COLUMN_WIDTH.actions },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
]);
</script>

{#snippet protocolCell(domain: Domain)}
	<Badge size="sm">{domain.https ? 'HTTPS' : 'HTTP'}</Badge>
{/snippet}

{#snippet enabledCell(domain: Domain)}
	{#if list.canWrite}
		<Switch
			aria-label={`Route ${domain.host}`}
			bind:checked={
				() => domain.enabled,
				(enabled) => list.setEnabled(domain, enabled)
			}
			onclick={(event) => event.stopPropagation()}
		/>
	{:else}
		<Badge size="sm">{domain.enabled ? 'Yes' : 'No'}</Badge>
	{/if}
{/snippet}

{#snippet actionsCell(domain: Domain)}
	<ResourceRowActions
		label={`Actions for ${domain.host}`}
		rowName={domain.host}
		quick={list.rowActions(domain)}
		actions={list.menuActions(domain)}
	/>
{/snippet}

<ResourceDataTable
	caption="Domains"
	{columns}
	data={list.domains}
	getRowId={(domain) => domain.id}
	rowLabel={(domain) => domain.host}
	isLoading={list.query.isPending}
	errorMessage={list.query.isError ? "Couldn't load domains" : undefined}
	onRetry={() => void list.query.refetch()}
	{empty}
	selectedRowId={list.panel.openId}
	onRowClick={list.panel.open}
/>

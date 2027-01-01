<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_GROW = { host: 2, service: 1.5 } as const;
const COLUMN_WIDTH = {
	route: 160,
	https: 96,
	enabled: 96,
} as const;
</script>

<script lang="ts">
import type { DomainListItem } from '@snapflow/api-client';
import { renderComponent } from '@tanstack/svelte-table';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import DomainHostLink from '#lib/features/domains/components/domain-host-link.svelte';
import DomainRoute from '#lib/features/domains/components/domain-route.svelte';
import DomainStateBadge from '#lib/features/domains/components/domain-state-badge.svelte';
import { domainPageHref } from '#lib/features/overview/lib/overview-lists.ts';
import { DomainsOverview } from '#lib/features/overview/state/domains-overview.svelte.ts';
import ServiceSummaryCell from '#lib/features/services/components/service-summary-cell.svelte';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Globe from '~icons/keyline-icons/globe-two-tone';

const list = new DomainsOverview();

const column = resourceColumnHelper<DomainListItem>();
const columns: ResourceColumnDefs<DomainListItem> = [
	column.accessor('host', {
		header: 'Host',
		meta: { grow: COLUMN_GROW.host },
		cell: ({ row }) =>
			renderComponent(DomainHostLink, { domain: row.original }),
	}),
	column.accessor('service.name', {
		id: 'service',
		header: 'Service',
		meta: { grow: COLUMN_GROW.service },
		cell: ({ row }) =>
			renderComponent(ServiceSummaryCell, { service: row.original.service }),
	}),
	column.accessor('port', {
		header: 'Path to port',
		meta: { width: COLUMN_WIDTH.route, visibleFrom: 'md' },
		cell: ({ row }) => renderComponent(DomainRoute, { domain: row.original }),
	}),
	column.accessor('https', {
		header: 'Protocol',
		meta: { width: COLUMN_WIDTH.https, visibleFrom: 'lg' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: getValue() ? 'HTTPS' : 'HTTP' }),
	}),
	column.accessor('verificationState', {
		header: 'Certificate',
		meta: { ...STATUS_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) =>
			renderComponent(DomainStateBadge, { domain: row.original }),
	}),
	column.accessor('enabled', {
		header: 'Enabled',
		meta: { width: COLUMN_WIDTH.enabled, visibleFrom: 'lg' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: getValue() ? 'Yes' : 'No' }),
	}),
];

function openDomain(domainId: string): void {
	const domain = list.shown.find(({ id }) => id === domainId);
	if (domain) void goto(domainPageHref(domain));
}
</script>

{#snippet filters()}
	<ResourceFilterPanel quickFields={list.fields} />
{/snippet}

{#snippet empty()}
	<ResourceListEmpty
		icon={Globe}
		message="No domains yet"
		description="Domains of every service in every project appear here."
		search={list.search.value}
		filterCount={list.filterTags.length}
		filters={list.filterTags}
		resource="domains"
		onClear={list.clearSearchAndFilters}
	/>
{/snippet}

<ResourceListPage
	title="Domains"
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: 'Search domains',
	}}
	filterTags={list.filterTags}
	filter={{ active: list.filterTags.length > 0, content: filters }}
>
	<ResourceDataTable
		caption="Domains"
		{columns}
		data={list.shown}
		getRowId={(domain) => domain.id}
		rowLabel={(domain) => domain.host}
		isLoading={list.query.isPending}
		isFetching={list.query.isFetching}
		errorMessage={list.query.isError ? "Couldn't load domains" : undefined}
		onRetry={() => void list.query.refetch()}
		onRowClick={openDomain}
		{empty}
		footer={pluralize(list.shown.length, 'domain')}
	/>
</ResourceListPage>

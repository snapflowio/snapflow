<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { MONEY_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const NAME_COLUMN_GROW = 2;
const SHARE_COLUMN_WIDTH = 152;
</script>

<script lang="ts">
import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { renderComponent } from '@tanstack/svelte-table';
import { projectUsageQueryOptions } from '#lib/api/billing/usage.ts';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import { resourceNameCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { moneyCell } from '#lib/components/resource/table/rich-cells.ts';
import Money from '#lib/components/ui/money.svelte';
import { USAGE_PROJECT_PARAM } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import {
	OTHER_CHARGES_DESCRIPTION,
	OTHER_ROW_ID,
	type ProjectUsageRow,
	projectUsageRows,
	SANDBOXES_ROW_ID,
} from '#lib/features/billing/lib/usage/project-usage.ts';
import { UsageSelection } from '#lib/features/billing/state/usage-selection.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import ProjectUsageBreakdown from './project-usage-breakdown.svelte';
import UsagePage from './usage-page.svelte';
import UsageShare from './usage-share.svelte';

const selection = new UsageSelection();

const query = createQuery(() => ({
	...projectUsageQueryOptions(selection.range),
	placeholderData: keepPreviousData,
}));
const rows = $derived(query.data ? projectUsageRows(query.data) : []);
const totalMicroUsd = $derived(query.data?.totalMicroUsd ?? '0');
const projectCount = $derived(
	rows.filter(({ usage }) => usage !== null).length
);
const panelRows = $derived(rows.filter(({ id }) => id !== SANDBOXES_ROW_ID));
const panel = new OpenRowParam(
	() => panelRows,
	(row) => row.id,
	{ param: USAGE_PROJECT_PARAM, closeWithBack: true }
);

const column = resourceColumnHelper<ProjectUsageRow>();
const columns: ResourceColumnDefs<ProjectUsageRow> = [
	column.accessor('name', {
		id: 'project',
		header: 'Project',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: row.original.icon },
				secondary: row.original.detail,
			}),
	}),
	column.display({
		id: 'share',
		header: 'Share',
		meta: { width: SHARE_COLUMN_WIDTH },
		cell: ({ row }) =>
			renderComponent(UsageShare, {
				microUsd: row.original.totalMicroUsd,
				totalMicroUsd,
			}),
	}),
	column.accessor('totalMicroUsd', {
		id: 'total',
		header: 'Total',
		enableSorting: false,
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ getValue }) => moneyCell(getValue()),
	}),
];

function openRow(rowId: string): void {
	if (rowId === SANDBOXES_ROW_ID) {
		void goto(`${resolvePath(Path.BILLING_USAGE_SANDBOXES)}${page.url.search}`);
	} else panel.open(rowId);
}
</script>

{#snippet empty()}
	<EmptyState icon={Gauge} bordered={false} title={selection.emptyMessage}>
		<p>Every project you deploy to shows up here with what it cost.</p>
	</EmptyState>
{/snippet}

{#snippet footer()}
	<span>{pluralize(projectCount, 'project')}</span>
	<span aria-hidden="true">·</span>
	<span class="flex items-center gap-1">
		<Money class="text-(--text-primary)" microUsd={totalMicroUsd} />
		total
	</span>
{/snippet}

<UsagePage title="Project usage" {selection} {query} empty={rows.length === 0}>
	<ResourceDataTable
		caption="Usage by project"
		{columns}
		data={rows}
		getRowId={(row) => row.id}
		rowLabel={(row) => `Open ${row.name}`}
		rowDimmed={() => query.isPlaceholderData}
		selectedRowId={panel.openId}
		onRowClick={openRow}
		isLoading={query.isLoading}
		isFetching={query.isFetching}
		errorMessage={query.isError ? "Couldn't load usage" : undefined}
		onRetry={() => void query.refetch()}
		{empty}
		{footer}
	/>
	<ResourceDetailsPanel
		open={panel.openId !== null}
		title={panel.row?.name ?? 'Project usage'}
		width="wide"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row?.usage}
			<ProjectUsageBreakdown usage={panel.row.usage} />
		{:else if panel.row?.id === OTHER_ROW_ID}
			<PanelSection>
				<KeyValueList framed={false}>
					<KeyValueRow label="Total">
						<Money microUsd={panel.row.totalMicroUsd} />
					</KeyValueRow>
				</KeyValueList>
				<p class="text-(--text-muted) text-sm">{OTHER_CHARGES_DESCRIPTION}</p>
			</PanelSection>
		{:else if query.data}
			<EmptyState icon={Gauge} title={selection.emptyMessage} />
		{/if}
	</ResourceDetailsPanel>
</UsagePage>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { SandboxListSortField, SortDirection } from '@snapflow/api-client';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';

interface EnvironmentSandboxesProps {
	projectId: string;
	environmentId: string;
	count: number | undefined;
	canCreate: boolean;
}

const NEWEST_LIMIT = 5;
const COLUMN_GROW = 3;
const COLUMN_WIDTH = { network: 144 } as const;
</script>

<script lang="ts">
import type { SandboxListItem } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import PageSection from '#lib/components/detail/page-section.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SandboxStateBadge from '#lib/features/sandboxes/components/sandbox-state-badge.svelte';
import { environmentNetworkLabel } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	environmentSandboxesHref,
	newEnvironmentSandboxHref,
	sandboxHref,
} from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

let { projectId, environmentId, count, canCreate }: EnvironmentSandboxesProps =
	$props();

const query = createQuery(() =>
	sandboxListQueryOptions({
		environmentId,
		limit: NEWEST_LIMIT,
		sort: SandboxListSortField.CreatedAt,
		order: SortDirection.Desc,
	})
);
const sandboxes = $derived(query.data?.items ?? []);
const total = $derived(count ?? sandboxes.length);
const link = $derived({ project: projectId, environment: environmentId });

const column = resourceColumnHelper<SandboxListItem>();
const columns: ResourceColumnDefs<SandboxListItem> = [
	column.accessor('name', {
		header: 'Sandbox',
		enableSorting: false,
		meta: { grow: COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				href: sandboxHref(row.original.id),
				tile: { icon: AppWindowTerminal },
			}),
	}),
	column.accessor('state', {
		header: 'Status',
		enableSorting: false,
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.accessor('environmentNetworkConnected', {
		header: 'Network',
		enableSorting: false,
		meta: { width: COLUMN_WIDTH.network, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({ label: environmentNetworkLabel(row.original) }),
	}),
	column.accessor('createdAt', {
		header: 'Created',
		enableSorting: false,
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
</script>

{#snippet stateCell(sandbox: SandboxListItem)}
	<SandboxStateBadge {sandbox} />
{/snippet}

{#snippet actions()}
	{#if total > 0}
		<Chip
			size="compact"
			variant="secondary"
			href={environmentSandboxesHref(link)}
		>
			View all
		</Chip>
	{/if}
	{#if canCreate}
		<Chip
			size="compact"
			variant="secondary"
			leftIcon={Plus}
			href={newEnvironmentSandboxHref(link)}
		>
			New sandbox
		</Chip>
	{/if}
{/snippet}

<PageSection
	title="Sandboxes"
	description={total > sandboxes.length
		? `The newest ${sandboxes.length} of ${pluralize(total, 'sandbox', 'sandboxes')}`
		: undefined}
	{actions}
>
	<ResourceDataTable
		caption="Sandboxes"
		{columns}
		data={sandboxes}
		getRowId={(sandbox) => sandbox.id}
		rowLabel={(sandbox) => sandbox.name}
		isLoading={query.isPending}
		isFetching={query.isFetching}
		errorMessage={query.isError ? "Couldn't load sandboxes" : undefined}
		onRetry={() => void query.refetch()}
		emptyMessage="No sandboxes in this environment"
		emptyIcon={AppWindowTerminal}
		footer={pluralize(total, 'sandbox', 'sandboxes')}
		onRowClick={(sandboxId) => void goto(sandboxHref(sandboxId))}
	/>
</PageSection>

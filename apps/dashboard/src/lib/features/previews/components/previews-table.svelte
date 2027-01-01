<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application, PreviewDeployment } from '@snapflow/api-client';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { PreviewsList } from '#lib/features/previews/state/previews-list.svelte.ts';

const PULL_REQUEST_COLUMN_GROW = 1.6;
const NEVER_LABEL = 'Never';

interface PreviewsTableProps {
	application: Application;
	list: PreviewsList;
	setupHref?: string;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { QUICK_ACTION_COLUMN_PX } from '#lib/components/resource/table/resource-table.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import {
	previewDeployedAt,
	previewName,
	previewSource,
	pullRequestTerms,
} from '#lib/features/previews/lib/preview.ts';
import GitPullRequest from '~icons/keyline-icons/git-pull-request-two-tone';
import PreviewHostLink from './preview-host-link.svelte';
import PreviewStatusBadge from './preview-status-badge.svelte';
import PullRequestLink from './pull-request-link.svelte';

let { application, list, setupHref }: PreviewsTableProps = $props();

const column = resourceColumnHelper<PreviewDeployment>();
const columns: ResourceColumnDefs<PreviewDeployment> = [
	column.accessor('pullRequestTitle', {
		header: 'Pull request',
		meta: { grow: PULL_REQUEST_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(pullRequestCell, row.original),
	}),
	column.accessor('branch', {
		header: 'Branch',
		meta: { grow: 1, visibleFrom: 'lg' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('status', {
		header: 'Status',
		meta: { ...STATUS_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor('url', {
		header: 'Host',
		meta: { grow: 1, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(hostCell, row.original),
	}),
	column.display({
		id: 'deployed',
		header: 'Last deployed',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) =>
			timestampCell(previewDeployedAt(row.original), NEVER_LABEL),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: QUICK_ACTION_COLUMN_PX },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet pullRequestCell(preview: PreviewDeployment)}
	<span class="flex min-w-0 flex-col">
		<OverflowText
			text={preview.pullRequestTitle}
			class="font-medium text-(--text-primary)"
		/>
		<span class="truncate text-(--text-muted) text-xs">
			<PullRequestLink {preview} />
			by {preview.pullRequestAuthor}
		</span>
	</span>
{/snippet}

{#snippet statusCell(preview: PreviewDeployment)}
	<PreviewStatusBadge {preview} />
{/snippet}

{#snippet hostCell(preview: PreviewDeployment)}
	<PreviewHostLink url={preview.url} />
{/snippet}

{#snippet actionsCell(preview: PreviewDeployment)}
	<ResourceRowActions
		label={`Actions for ${previewName(preview)}`}
		rowName={previewName(preview)}
		quick={list.openActions(preview)}
		actions={list.menuActions(preview)}
	/>
{/snippet}

{#snippet setupAction()}
	<Chip variant="primary" size="compact" href={setupHref}>Set up previews</Chip>
{/snippet}

{#snippet emptyState()}
	{#if application.isPreviewDeploymentsActive}
		<EmptyState
			icon={GitPullRequest}
			title="No previews yet"
			description={`Open a ${pullRequestTerms(application).one} into ${previewSource(application)?.branch} to get one.`}
			size="sm"
			bordered={false}
		/>
	{:else}
		<EmptyState
			icon={GitPullRequest}
			title="Previews are off"
			description={setupHref
				? `Turn them on in the settings, then open a ${pullRequestTerms(application).one}.`
				: 'Ask a member who can edit this service to turn them on.'}
			actions={setupHref ? setupAction : undefined}
			size="sm"
			bordered={false}
		/>
	{/if}
{/snippet}

<ResourceDataTable
	caption="Previews"
	{columns}
	data={list.previews}
	getRowId={({ id }) => id}
	rowLabel={previewName}
	isLoading={list.query.isPending}
	errorMessage={list.query.isError ? "Couldn't load previews" : undefined}
	onRetry={() => void list.query.refetch()}
	empty={emptyState}
	footer={`${list.previews.length} of ${application.previewLimit} previews`}
	selectedRowId={list.panel.openId}
	onRowClick={list.panel.open}
/>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SquareStack from '@lucide/svelte/icons/square-stack';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import DeploymentLogsPanel from '#lib/features/deployments/components/deployment-logs-panel.svelte';
import DeploymentsTable from '#lib/features/deployments/components/deployments-table.svelte';
import {
	DEPLOYMENT_KIND_OPTIONS,
	DEPLOYMENT_SEARCH_PLACEHOLDER,
	DEPLOYMENT_STATUS_OPTIONS,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { DeploymentsList } from '#lib/features/deployments/state/deployments-list.svelte.ts';

const list = new DeploymentsList();
</script>

{#snippet filters()}
	<ResourceFilterPanel
		quickFields={[
			{
				id: 'status',
				label: 'Status',
				options: DEPLOYMENT_STATUS_OPTIONS,
				values: list.status ? [list.status] : [],
				onChange: list.setStatus,
			},
			{
				id: 'kind',
				label: 'Type',
				options: DEPLOYMENT_KIND_OPTIONS,
				values: list.kind ? [list.kind] : [],
				onChange: list.setKind,
			},
		]}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		icon={SquareStack}
		message="No deployments yet"
		description="Deployments from applications and compose will appear here."
		search={list.search.value}
		filterCount={list.filterTags.length}
		filters={list.filterTags}
		resource="deployments"
		onClear={list.clearSearchAndFilters}
	/>
{/snippet}

<ResourceListPage
	title="Deployments"
	filterTags={list.filterTags}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: DEPLOYMENT_SEARCH_PLACEHOLDER,
	}}
	filter={{ active: list.filterTags.length > 0, content: filters }}
>
	<DeploymentsTable
		caption="Deployments"
		deployments={list.deployments}
		showService
		isLoading={list.query.isLoading}
		isFetching={list.query.isFetching}
		isError={list.query.isError}
		hasMore={list.query.hasNextPage}
		loadingMore={list.query.isFetchingNextPage}
		onLoadMore={list.loadMore}
		onRetry={() => void list.query.refetch()}
		openDeploymentId={list.panel.openId}
		onOpen={list.panel.open}
		rowActions={list.rowActions}
		empty={emptyState}
	/>
	<DeploymentLogsPanel {list} showService />
</ResourceListPage>

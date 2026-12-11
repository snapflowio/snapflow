<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Boxes from '@lucide/svelte/icons/boxes';
import { MediaQuery } from 'svelte/reactivity';
import { breakpointQuery } from '#lib/components/layouts/breakpoints.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import {
	createHeaderAction,
	type ResourceCreateAction,
} from '#lib/components/resource/resource-header.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceSearchField from '#lib/components/resource/resource-search-field.svelte';
import ResourceSortMenu from '#lib/components/resource/resource-sort-menu.svelte';
import DeploymentsTable from '#lib/features/templates/components/deployments-table.svelte';
import { DEPLOYMENT_SEARCH_PLACEHOLDER } from '#lib/features/templates/lib/template-deployments-list.ts';
import { TemplateDeploymentsList } from '#lib/features/templates/state/template-deployments-list.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

const list = new TemplateDeploymentsList();
const isDesktop = new MediaQuery(breakpointQuery('md'));
const create = $derived<ResourceCreateAction>({
	label: 'Deploy a template',
	onSelect: () => void goto(resolve('/(app)/(dashboard)/templates')),
	disabled: !list.canWrite,
	disabledReason: 'You need sandbox write access',
});
const actions = $derived([createHeaderAction(create)]);
let sortOpen = $state(false);
</script>

{#snippet emptyState()}
	<ResourceListEmpty
		icon={Boxes}
		message="No deployments yet"
		description="Deploy a game server, AI tool or database from a template."
		{create}
		search={list.search.value}
		resource="deployments"
		onClear={list.clearSearch}
	/>
{/snippet}

<PageColumn title="Deployments" {actions}>
	<div class="flex items-center gap-2">
		<ResourceSearchField
			value={list.search.value}
			onValueChange={(value) => (list.search.value = value)}
			placeholder={DEPLOYMENT_SEARCH_PLACEHOLDER}
			aria-label="Search deployments"
			class="md:max-w-64"
		/>
		{#if !isDesktop.current}
			<ResourceSortMenu
				sort={list.sortConfig}
				open={sortOpen}
				onOpenChange={(open) => (sortOpen = open)}
			/>
		{/if}
	</div>
	<DeploymentsTable
		rows={list.pagination.rows}
		isLoading={list.deploymentsQuery.isPending}
		isError={list.deploymentsQuery.isError}
		onOpen={list.open}
		onRetry={() => void list.deploymentsQuery.refetch()}
		sortConfig={list.sortConfig}
		pagination={list.pagination.config}
		footer={pluralize(list.rows.length, 'deployment')}
		empty={emptyState}
	/>
</PageColumn>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ResourceHeaderProps } from '#lib/components/resource/resource-header.svelte';
import type { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';

interface AdminListPageProps
	extends Pick<ResourceHeaderProps, 'trailing' | 'actions' | 'create'> {
	title: string;
	controls: AdminListControls;
	searchPlaceholder?: string;
	filter?: Snippet;
	children: Snippet;
}
</script>

<script lang="ts">
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';

let {
	title,
	controls,
	searchPlaceholder,
	filter,
	children,
	...header
}: AdminListPageProps = $props();

const hasFilter = $derived(
	filter !== undefined || controls.filterFields.length > 0
);
</script>

{#snippet quickFilters()}
	<ResourceFilterPanel quickFields={controls.filterFields} />
{/snippet}

<ResourceListPage
	{...header}
	{title}
	search={searchPlaceholder === undefined
		? undefined
		: controls.searchConfig(searchPlaceholder)}
	filterTags={controls.filterTags}
	onClearFilters={controls.clearFilters}
	filter={hasFilter
		? { content: filter ?? quickFilters, active: controls.filterCount > 0 }
		: undefined}
	sort={controls.sortConfig.options.length > 0
		? controls.sortConfig
		: undefined}
>
	{@render children()}
</ResourceListPage>

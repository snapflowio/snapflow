<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import ListingFilterPanel from '#lib/features/listings/components/listing-filter-panel.svelte';
import ListingsTable from '#lib/features/listings/components/listings-table.svelte';
import {
	DEFAULT_MACHINE_SORT,
	isMachineBrowseSort,
	MACHINE_SORT_DIRECTIONS,
	MACHINE_SORT_OPTIONS,
} from '#lib/features/listings/lib/machine-filters.ts';
import {
	LISTING_SEGMENTS,
	MachineBrowser,
} from '#lib/features/listings/state/machine-browser.svelte.ts';
import Cpu from '~icons/keyline-icons/cpu-two-tone';

const browser = new MachineBrowser();
const query = $derived(browser.listingsQuery);
const sortActive = $derived(
	browser.sort === DEFAULT_MACHINE_SORT
		? null
		: { column: browser.sort, direction: MACHINE_SORT_DIRECTIONS[browser.sort] }
);
const sortConfig = $derived<ResourceSortConfig>({
	options: MACHINE_SORT_OPTIONS,
	active: sortActive,
	onSort: (column) => {
		if (isMachineBrowseSort(column)) browser.update({ sort: column });
	},
	onClear: browser.clearSort,
});
function clearNarrowing(): void {
	if (browser.query) browser.clearSearch();
	browser.clearFilters();
}
</script>

{#snippet filters()}
	<ListingFilterPanel {browser} />
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		icon={Cpu}
		message="No machine has room for this size"
		description="Pick a smaller size under Filters, or show unavailable machines too."
		search={browser.query}
		filterCount={browser.narrowingTags.length}
		filters={browser.narrowingTags}
		resource="machines"
		onClear={clearNarrowing}
	/>
{/snippet}

<ResourceListPage
	title="Marketplace"
	filterTags={browser.filterTags}
	onClearFilters={browser.clearFilters}
	search={{
		value: browser.search.value,
		onChange: (value) => (browser.search.value = value),
		placeholder: 'Search machines',
	}}
	filter={{ active: browser.filterCount > 0, content: filters }}
	sort={sortConfig}
	views={{
		options: LISTING_SEGMENTS,
		value: browser.segment,
		onChange: browser.changeSegment,
		label: 'Category',
	}}
>
	<ListingsTable
		machines={browser.machines}
		{sortConfig}
		isLoading={query.isPending}
		isFetching={query.isFetching && !query.isFetchingNextPage}
		isError={query.isError}
		hasMore={query.hasNextPage}
		loadingMore={query.isFetchingNextPage}
		onLoadMore={browser.loadMore}
		onRetry={() => void query.refetch()}
		detailHref={browser.detailHref}
		empty={emptyState}
	/>
</ResourceListPage>

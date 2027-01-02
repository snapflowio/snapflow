<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';

const OLDER_TITLE = 'No match in the entries loaded so far';
const OLDER_DESCRIPTION =
	'Search looks through the entries already loaded. Older entries are loaded on request.';

interface SettlementLogEmptyProps {
	message: string;
	resource: string;
	controls: AdminListControls;
	hasOlder: boolean;
	loadingOlder: boolean;
	onLoadOlder: () => void;
}
</script>

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SearchX from '~icons/keyline-icons/search-x-two-tone';

let {
	message,
	resource,
	controls,
	hasOlder,
	loadingOlder,
	onLoadOlder,
}: SettlementLogEmptyProps = $props();
</script>

{#snippet olderActions()}
	<Chip
		variant="secondary"
		size="compact"
		loading={loadingOlder}
		onclick={onLoadOlder}
	>
		Load older entries
	</Chip>
	<Chip variant="ghost" size="compact" onclick={controls.clearSearchAndFilters}>
		Clear search
	</Chip>
{/snippet}

{#if hasOlder}
	<EmptyState
		icon={SearchX}
		bordered={false}
		title={OLDER_TITLE}
		actions={olderActions}
	>
		<p>{OLDER_DESCRIPTION}</p>
	</EmptyState>
{:else}
	<ResourceListEmpty
		{message}
		{resource}
		search={controls.search.value}
		filterCount={controls.filterCount}
		filters={controls.filterTags}
		onClear={controls.clearSearchAndFilters}
	/>
{/if}

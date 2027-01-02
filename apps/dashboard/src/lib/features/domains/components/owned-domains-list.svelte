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
import type { OwnedDomains } from '#lib/features/domains/state/owned-domains.svelte.ts';

interface OwnedDomainsListProps {
	list: OwnedDomains;
	noun: string;
	composeId?: string | null;
	children?: Snippet;
}
</script>

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import DomainPanel from '#lib/features/domains/components/domain-panel.svelte';
import DomainsTable from '#lib/features/domains/components/domains-table.svelte';
import Globe from '~icons/keyline-icons/globe-two-tone';
import Search from '~icons/keyline-icons/search-two-tone';

let {
	list,
	noun,
	composeId = null,
	children,
}: OwnedDomainsListProps = $props();

const none = $derived(list.query.data?.length === 0);
</script>

{#snippet noMatches()}
	<EmptyState
		icon={Search}
		title="No domains match this filter"
		size="sm"
		bordered={false}
	/>
{/snippet}

{#if none}
	<EmptyState
		icon={Globe}
		title="No domains yet"
		description={`Add one to open this ${noun} in a browser.`}
	/>
{:else}
	<ChipInput
		icon={Search}
		value={list.search}
		oninput={(event) => {
			list.search = event.currentTarget.value;
		}}
		placeholder="Filter by host..."
		aria-label="Filter by host"
		class="md:max-w-64"
	/>
	<DomainsTable
		showService={composeId !== null}
		state={list}
		empty={noMatches}
	/>
	{#if list.all.length > 0}
		{@render children?.()}
	{/if}
{/if}
<DomainPanel state={list} />

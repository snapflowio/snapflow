<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { useIntersectionObserver, watch } from 'runed';
import Spinner from '#lib/components/ui/spinner.svelte';

interface LoadMoreSentinelProps {
	loading: boolean;
	loadedCount: number;
	onLoadMore: () => void;
}

let { loading, loadedCount, onLoadMore }: LoadMoreSentinelProps = $props();

let sentinel = $state<HTMLElement>();
let visible = $state(false);
let requestedAtCount: number | null = null;

useIntersectionObserver(
	() => sentinel,
	(entries) => {
		visible = entries.at(-1)?.isIntersecting ?? false;
		if (!visible) requestedAtCount = null;
	}
);

watch(
	[() => visible, () => loading, () => loadedCount],
	([isVisible, isLoading, count]) => {
		if (!isVisible || isLoading || count === requestedAtCount) return;
		requestedAtCount = count;
		onLoadMore();
	}
);
</script>

<div bind:this={sentinel} class="flex items-center justify-center py-4">
	{#if loading}
		<Spinner />
	{/if}
</div>

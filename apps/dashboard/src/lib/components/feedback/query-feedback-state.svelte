<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const QUERY_SKELETON_ROWS = 4;
</script>

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import { cn } from '#lib/utils/utils.ts';
import FeedbackState, { type FeedbackVariant } from './feedback-state.svelte';
import type { ViewedQuery } from './query-view.svelte';

interface QueryFeedbackStateProps {
	class?: ClassValue;
	errorMessage: string;
	loadingMessage?: string;
	variant?: FeedbackVariant;
	query: Omit<ViewedQuery, 'data'>;
}

let {
	class: className,
	errorMessage,
	loadingMessage,
	variant,
	query,
}: QueryFeedbackStateProps = $props();
</script>

{#if query.isError}
	<FeedbackState
		class={cn('flex-1', className)}
		tone="error"
		{variant}
		message={errorMessage}
		retrying={query.isFetching}
		onRetry={() => void query.refetch()}
	/>
{:else}
	<Skeleton
		class="h-4"
		groupClass={cn('flex-1 gap-3 py-2', className)}
		repeat={QUERY_SKELETON_ROWS}
		fade
		label={loadingMessage}
	/>
{/if}

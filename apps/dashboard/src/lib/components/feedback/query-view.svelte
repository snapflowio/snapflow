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
import type { ClassValue } from 'svelte/elements';
import type { FeedbackVariant } from './feedback-state.svelte';

export interface ViewedQuery<TData = unknown> {
	readonly data: TData | undefined;
	readonly isError: boolean;
	readonly isFetching: boolean;
	refetch: () => unknown;
}
</script>

<script lang="ts" generics="TData">
import QueryFeedbackState from './query-feedback-state.svelte';
import RefreshNotice from './refresh-notice.svelte';

interface QueryViewProps {
	query: ViewedQuery<TData>;
	errorMessage: string;
	loadingMessage?: string;
	variant?: FeedbackVariant;
	class?: ClassValue;
	refreshClass?: ClassValue;
	pending?: Snippet | null;
	failed?: Snippet;
	children: Snippet<[TData]>;
}

let {
	query,
	errorMessage,
	loadingMessage,
	variant,
	class: className,
	refreshClass,
	pending,
	failed,
	children,
}: QueryViewProps = $props();
</script>

{#if query.data !== undefined}
	{#if query.isError}
		<RefreshNotice
			class={refreshClass}
			retrying={query.isFetching}
			onRetry={query.refetch}
		/>
	{/if}
	{@render children(query.data)}
{:else if failed && query.isError}
	{@render failed()}
{:else if pending !== undefined && !query.isError}
	{@render pending?.()}
{:else}
	<QueryFeedbackState
		{query}
		{errorMessage}
		{loadingMessage}
		{variant}
		class={className}
	/>
{/if}

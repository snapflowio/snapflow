<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" generics="TData">
import type { Snippet } from 'svelte';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import QueryView, {
	type ViewedQuery,
} from '#lib/components/feedback/query-view.svelte';
import WorkloadPaneError from './workload-pane-error.svelte';

interface WorkloadPaneQueryProps {
	query: ViewedQuery<TData>;
	errorMessage?: string;
	loadingLabel?: string;
	inset?: boolean;
	children: Snippet<[TData]>;
}

const LOAD_FAILED_MESSAGE = 'This page could not be loaded';

let {
	query,
	errorMessage = LOAD_FAILED_MESSAGE,
	loadingLabel,
	inset,
	children,
}: WorkloadPaneQueryProps = $props();
</script>

{#snippet pending()}
	<PaneConnecting label={loadingLabel} />
{/snippet}

{#snippet failed()}
	<WorkloadPaneError
		{inset}
		message={errorMessage}
		onRetry={() => void query.refetch()}
	/>
{/snippet}

<QueryView
	{query}
	{errorMessage}
	{pending}
	{failed}
	refreshClass="border-border border-b px-4 py-2"
	{children}
/>

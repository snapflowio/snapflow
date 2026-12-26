<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MAX_FORK_TREE_DEPTH = 3;
</script>

<script lang="ts">
import type { Sandbox } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import { sandboxForkChildrenQueryOptions } from '#lib/api/sandboxes/sandbox-forks.ts';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import ForkTreeNodeRow from './fork-tree-node-row.svelte';
import SandboxTreeRow from './sandbox-tree-row.svelte';

interface ForkTreeNodeRowProps {
	depth: number;
	sandbox: Sandbox;
}

let { depth, sandbox }: ForkTreeNodeRowProps = $props();

let expanded = $state(false);
const forks = createQuery(() => ({
	...sandboxForkChildrenQueryOptions(sandbox.id),
	enabled: expanded,
}));
</script>

<li>
	<SandboxTreeRow
		{sandbox}
		{depth}
		{expanded}
		loading={expanded && forks.isPending}
		canExpand={depth < MAX_FORK_TREE_DEPTH}
		onToggle={() => (expanded = !expanded)}
	/>
	{#if expanded}
		{#if forks.isRefetchError}
			<RefreshNotice
				class="px-2 py-1 text-xs"
				retrying={forks.isFetching}
				onRetry={forks.refetch}
			/>
		{:else if forks.isError}
			<p role="alert" class="px-2 py-1 text-(--text-error) text-xs">
				{userErrorMessage(forks.error)}
			</p>
		{/if}
		{#if forks.data?.length}
			<ul>
				{#each forks.data as child (child.id)}
					<ForkTreeNodeRow sandbox={child} depth={depth + 1} />
				{/each}
			</ul>
		{/if}
	{/if}
</li>

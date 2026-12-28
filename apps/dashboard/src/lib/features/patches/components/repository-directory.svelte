<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface RepositoryDirectoryProps {
	path: string;
	label?: string;
	level?: number;
}
</script>

<script lang="ts">
import { RepositoryEntryType } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { repositoryDirectoryQueryOptions } from '#lib/api/services/repository.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Spinner from '#lib/components/ui/spinner.svelte';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import {
	FILE_TREE_EDGE_PADDING,
	FILE_TREE_INDENT_PIXELS,
} from '#lib/features/workloads/state/files/filesystem-tree-state.svelte.ts';
import RepositoryDirectory from './repository-directory.svelte';
import RepositoryEntryRow from './repository-entry-row.svelte';

let { path, label, level = 0 }: RepositoryDirectoryProps = $props();

const workspace = getPatchWorkspace();
const query = createQuery(() =>
	repositoryDirectoryQueryOptions(workspace.serviceId, path)
);
const indent = $derived(
	`${FILE_TREE_EDGE_PADDING + level * FILE_TREE_INDENT_PIXELS}px`
);
</script>

<ul aria-label={label}>
	{#if query.data}
		{#each query.data.entries as entry (entry.path)}
			{const expanded = $derived(workspace.isExpanded(entry.path))}
			<li>
				<RepositoryEntryRow {entry} {indent} {expanded} />
				{#if entry.type === RepositoryEntryType.Directory && expanded}
					<RepositoryDirectory
						path={entry.path}
						label={entry.name}
						level={level + 1}
					/>
				{/if}
			</li>
		{:else}
			<li
				class="py-1.5 pr-4 text-(--text-muted) text-sm"
				style:padding-left={indent}
			>
				Empty folder
			</li>
		{/each}
		{#if query.data.truncated}
			<li
				class="text-pretty py-1.5 pr-4 text-(--text-muted) text-xs"
				style:padding-left={indent}
			>
				Only the first {query.data.entries.length} files are shown. Use New file
				to open another one by its path.
			</li>
		{/if}
	{:else if query.isError && !query.isFetching}
		<li
			role="alert"
			class="flex items-center gap-2 py-1 pr-2 text-(--text-error) text-xs"
			style:padding-left={indent}
		>
			<span class="min-w-0 flex-1 text-pretty">{query.error.message}</span>
			<Chip size="compact" onclick={() => void query.refetch()}>Try again</Chip>
		</li>
	{:else}
		<li class="flex h-8 items-center" style:padding-left={indent}>
			<Spinner label="Loading the folder" />
		</li>
	{/if}
</ul>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';
import type { FilesystemTreeEntry } from '#lib/features/workloads/lib/files/filesystem-tree-drop-target.ts';
import type { FilesystemTree } from '#lib/features/workloads/state/files/filesystem-tree-state.svelte.ts';
import {
	FILE_TREE_EDGE_PADDING,
	FILE_TREE_INDENT_PIXELS,
} from '#lib/features/workloads/state/files/filesystem-tree-state.svelte.ts';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import File from '~icons/keyline-icons/file-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';
import LoaderCircle from '~icons/keyline-icons/loader-circle-two-tone';

interface FilesystemTreeRowProps {
	entry: FilesystemTreeEntry;
	node: FilesystemNode;
	rowSize: number;
	rowStart: number;
	selected: boolean;
	tree: FilesystemTree;
}

let { entry, node, rowSize, rowStart, selected, tree }: FilesystemTreeRowProps =
	$props();

const path = $derived(node.path);
const expanded = $derived(tree.isExpanded(path));
const loading = $derived(tree.isLoading(path));
const focused = $derived(tree.keyboard.isFocused(path));
const size = $derived(formatBytes(node.size));
const NodeIcon = $derived(node.isDir ? Folder : File);

let toggle: HTMLSpanElement | null = null;

const handleClick = (event: MouseEvent) => {
	if (
		node.isDir &&
		event.target instanceof Node &&
		toggle?.contains(event.target)
	) {
		event.stopPropagation();
		tree.toggleRow(path);
		return;
	}
	tree.activateRow(path);
};
</script>

<button
	type="button"
	role="treeitem"
	aria-busy={loading || undefined}
	aria-expanded={node.isDir ? expanded : undefined}
	aria-label={node.isDir ? node.name : `${node.name}, ${size}`}
	aria-level={entry.level + 1}
	aria-posinset={entry.posInSet + 1}
	aria-selected={selected}
	aria-setsize={entry.setSize}
	draggable="true"
	tabindex={focused ? 0 : -1}
	onclick={handleClick}
	ondragstart={() => tree.drag.startRow(path)}
	ondragenter={(event) => event.preventDefault()}
	ondragover={(event) => tree.drag.overRow(event, path)}
	ondragleave={tree.drag.leaveRow}
	ondrop={(event) => tree.drag.dropOnRow(event, path)}
	{@attach tree.keyboard.focusRow(path)}
	class={[
		'absolute left-0 flex w-full items-center gap-1.5 pr-2 text-left text-(--text-body) text-sm outline-none hover-hover:bg-surface-hover focus-visible:focus-ring-inset',
		selected && 'bg-surface-active text-(--text-primary)',
		focused && !selected && 'bg-surface-hover',
		tree.drag.isOver(path) && 'bg-surface-active',
	]}
	style:height={`${rowSize}px`}
	style:padding-left={`${FILE_TREE_EDGE_PADDING + entry.level * FILE_TREE_INDENT_PIXELS}px`}
	style:transform={`translateY(${rowStart + FILE_TREE_EDGE_PADDING}px)`}
>
	<span
		bind:this={toggle}
		class="flex size-4 shrink-0 items-center justify-center text-(--text-muted)"
		title={node.isDir
			? `${expanded ? 'Collapse' : 'Expand'} ${node.name}`
			: undefined}
	>
		{#if loading}
			<LoaderCircle class="size-3.5 animate-spin motion-reduce:animate-none" />
		{:else if node.isDir && expanded}
			<ChevronDown />
		{:else if node.isDir}
			<ChevronRight />
		{/if}
	</span>
	<NodeIcon class="size-3.5 shrink-0 text-(--text-icon)" />
	<span class="truncate">{node.name}</span>
	{#if !node.isDir}
		<span class="ml-auto shrink-0 text-(--text-muted) text-xs tabular-nums">
			{size}
		</span>
	{/if}
</button>

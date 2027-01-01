<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';
import { FILE_TREE_EDGE_PADDING } from '#lib/features/workloads/state/files/filesystem-tree-state.svelte.ts';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import File from '~icons/keyline-icons/file-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';

interface FilesystemSearchResultRowProps {
	node: FilesystemNode;
	onSelect: () => void;
	rowSize: number;
	rowStart: number;
	selected: boolean;
}

let {
	node,
	onSelect,
	rowSize,
	rowStart,
	selected,
}: FilesystemSearchResultRowProps = $props();

const NodeIcon = $derived(node.isDir ? Folder : File);
</script>

<li
	class="absolute left-0 w-full"
	style:height={`${rowSize}px`}
	style:transform={`translateY(${rowStart + FILE_TREE_EDGE_PADDING}px)`}
>
	<button
		type="button"
		aria-current={selected || undefined}
		onclick={onSelect}
		class={[
			'flex size-full items-center gap-1.5 pr-2 text-left text-(--text-body) text-sm outline-none hover-hover:bg-surface-hover focus-visible:focus-ring-inset focus-visible:bg-surface-hover',
			selected && 'bg-surface-active text-(--text-primary)',
		]}
		style:padding-left={`${FILE_TREE_EDGE_PADDING}px`}
	>
		<span
			class="flex size-4 shrink-0 items-center justify-center text-(--text-muted)"
		>
			{#if node.isDir}
				<ChevronRight />
			{/if}
		</span>
		<NodeIcon class="size-3.5 shrink-0 text-(--text-icon)" />
		<span class="truncate">{node.path}</span>
	</button>
</li>

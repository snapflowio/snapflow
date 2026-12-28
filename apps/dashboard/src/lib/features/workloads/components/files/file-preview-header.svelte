<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const COPY_LABEL = 'Copy contents';

function neighborPaths(filePaths: readonly string[], path: string) {
	const fileIndex = filePaths.indexOf(path);
	if (fileIndex < 0) return { nextPath: null, previousPath: null };
	return {
		nextPath: filePaths[fileIndex + 1] ?? null,
		previousPath: filePaths[fileIndex - 1] ?? null,
	};
}
</script>

<script lang="ts">
import ArrowDown from '@lucide/svelte/icons/arrow-down';
import ArrowUp from '@lucide/svelte/icons/arrow-up';
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import Download from '@lucide/svelte/icons/download';
import MoreHorizontal from '@lucide/svelte/icons/ellipsis';
import FilePen from '@lucide/svelte/icons/file-pen';
import FolderInput from '@lucide/svelte/icons/folder-input';
import KeyRound from '@lucide/svelte/icons/key-round';
import Pencil from '@lucide/svelte/icons/pencil';
import Wrap from '@lucide/svelte/icons/text-wrap';
import type { FilesystemNode } from '#lib/api/workloads/filesystem-path.ts';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import NoWrap from '#lib/components/icons/no-wrap.svelte';
import Trash from '#lib/components/icons/trash.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import FileHeading from './file-heading.svelte';

interface FilePreviewHeaderProps {
	node: FilesystemNode;
	editable: boolean;
	onEdit?: () => void;
	onRename: () => void;
	onMove: () => void;
	onChangePermissions: () => void;
	onDelete: () => void;
	filePaths?: readonly string[];
	onSelect?: (path: string) => void;
	onDownload: (node: FilesystemNode) => void;
	textContent?: string | null;
	canWrap?: boolean;
	wrapLines?: boolean;
	onToggleWrap?: () => void;
}

let {
	node,
	editable,
	onEdit,
	onRename,
	onMove,
	onChangePermissions,
	onDelete,
	filePaths = [],
	onSelect,
	onDownload,
	textContent = null,
	canWrap = false,
	wrapLines = false,
	onToggleWrap,
}: FilePreviewHeaderProps = $props();

const neighbors = $derived(neighborPaths(filePaths, node.path));
const clipboard = new CopyToClipboard();
</script>

{#snippet action(
	label: string,
	icon: IconComponent,
	onclick: () => void,
	disabled = false,
	disabledReason: string | null = null
)}
	<IconButton
		variant="ghost"
		{label}
		{icon}
		{disabled}
		{disabledReason}
		{onclick}
	/>
{/snippet}

<div
	class="flex h-12 shrink-0 items-center justify-between gap-2 border-border border-b px-4"
>
	<FileHeading {node} />
	<div class="flex shrink-0 items-center gap-0.5">
		{#if onEdit}
			{@render action('Edit', FilePen, onEdit, !editable)}
		{/if}
		{#if textContent !== null}
			<IconButton
				variant="ghost"
				label={COPY_LABEL}
				tooltipContent={clipboard.copied ? 'Copied' : COPY_LABEL}
				icon={clipboard.copied ? Check : Copy}
				onclick={() => void clipboard.copy(textContent ?? '')}
			/>
		{/if}
		{#if textContent !== null && canWrap && onToggleWrap}
			{@render action(
				wrapLines ? 'Disable wrap' : 'Wrap lines',
				wrapLines ? NoWrap : Wrap,
				onToggleWrap
			)}
		{/if}
		{@render action(node.isDir ? 'Download as zip' : 'Download', Download, () =>
			onDownload(node)
		)}
		{#if onSelect}
			{@render action(
				'Previous file',
				ArrowUp,
				() => neighbors.previousPath && onSelect(neighbors.previousPath),
				false,
				neighbors.previousPath ? null : 'No previous file'
			)}
			{@render action(
				'Next file',
				ArrowDown,
				() => neighbors.nextPath && onSelect(neighbors.nextPath),
				false,
				neighbors.nextPath ? null : 'No next file'
			)}
		{/if}
		<DropdownMenu>
			<DropdownMenuTrigger>
				{#snippet child({ props })}
					<IconButton
						{...props}
						variant="ghost"
						label={`Actions for ${node.name}`}
						icon={MoreHorizontal}
						disabled={!editable}
					/>
				{/snippet}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onSelect={onRename}>
					<Pencil />
					<span class={MENU_LABEL_CLASS}>Rename</span>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={onMove}>
					<FolderInput />
					<span class={MENU_LABEL_CLASS}>Move</span>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={onChangePermissions}>
					<KeyRound />
					<span class={MENU_LABEL_CLASS}>Permissions</span>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem onSelect={onDelete}>
					<Trash />
					<span class={MENU_LABEL_CLASS}>Delete</span>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
</div>

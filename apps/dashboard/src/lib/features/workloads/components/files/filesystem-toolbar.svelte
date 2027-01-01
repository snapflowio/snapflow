<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import ResourceOptionsBar from '#lib/components/resource/resource-options-bar.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import type { FilesystemExplorer } from '#lib/features/workloads/state/files/filesystem-explorer.svelte.ts';
import FilePlus from '~icons/keyline-icons/file-plus-two-tone';
import FolderPlus from '~icons/keyline-icons/folder-plus-two-tone';
import ListCollapse from '~icons/keyline-icons/list-collapse-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';
import Upload from '~icons/keyline-icons/upload-two-tone';

interface FilesystemToolbarProps {
	busy: boolean;
	explorer: FilesystemExplorer;
	onCreateFile: () => void;
	onCreateFolder: () => void;
	onRefresh: () => void;
	onUpload: (files: readonly File[]) => void;
}

let {
	busy,
	explorer,
	onCreateFile,
	onCreateFolder,
	onRefresh,
	onUpload,
}: FilesystemToolbarProps = $props();

let uploadInput = $state<HTMLInputElement | null>(null);
</script>

{#snippet toolChip(label: string, icon: IconComponent, onclick: () => void)}
	<Chip
		aria-label={label}
		variant="secondary"
		class="@max-3xl/files-toolbar:gap-0"
		size="compact"
		leftIcon={icon}
		disabled={busy}
		{onclick}
	>
		<span class="@max-3xl/files-toolbar:hidden">{label}</span>
	</Chip>
{/snippet}

{#snippet tools()}
	<IconButton
		size="md"
		label="Refresh"
		icon={RefreshCw}
		disabled={busy}
		onclick={onRefresh}
	/>
	<IconButton
		size="md"
		label="Collapse all"
		icon={ListCollapse}
		onclick={explorer.tree.collapseAll}
	/>
	{@render toolChip('New file', FilePlus, onCreateFile)}
	{@render toolChip('New folder', FolderPlus, onCreateFolder)}
	{@render toolChip('Upload', Upload, () => uploadInput?.click())}
	<input
		bind:this={uploadInput}
		type="file"
		multiple
		class="sr-only"
		tabindex="-1"
		aria-hidden="true"
		onchange={(event) => {
			const files = Array.from(event.currentTarget.files ?? []);
			event.currentTarget.value = '';
			onUpload(files);
		}}
	>
{/snippet}

<div class="@container/files-toolbar">
	<ResourceOptionsBar
		search={{
			value: explorer.search.value,
			onChange: (value) => (explorer.search.value = value),
			placeholder: 'Search files',
			ariaLabel: 'Search files',
		}}
		extras={tools}
	/>
</div>

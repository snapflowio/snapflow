<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type RepositoryDirectoryEntry,
	RepositoryEntryType,
} from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import FileArrowRight from '~icons/keyline-icons/file-arrow-right-two-tone';
import File from '~icons/keyline-icons/file-two-tone';
import FolderCode from '~icons/keyline-icons/folder-code-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';

interface RepositoryEntryRowProps {
	entry: RepositoryDirectoryEntry;
	indent: string;
	expanded: boolean;
}

const ENTRY_ICON: Readonly<Record<RepositoryEntryType, IconComponent>> = {
	[RepositoryEntryType.File]: File,
	[RepositoryEntryType.Directory]: Folder,
	[RepositoryEntryType.Symlink]: FileArrowRight,
	[RepositoryEntryType.Submodule]: FolderCode,
};
</script>

<script lang="ts">
import { ServicePatchType } from '@snapflow/api-client';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import PatchTypeBadge from './patch-type-badge.svelte';

let { entry, indent, expanded }: RepositoryEntryRowProps = $props();

const workspace = getPatchWorkspace();
const directory = $derived(entry.type === RepositoryEntryType.Directory);
const patch = $derived(directory ? null : workspace.list.find(entry.path));
const selected = $derived(!directory && workspace.path === entry.path);
const EntryIcon = $derived(ENTRY_ICON[entry.type]);

function activate(): void {
	if (directory) workspace.toggleDirectory(entry.path);
	else workspace.select(entry.path);
}
</script>

<button
	type="button"
	disabled={entry.type === RepositoryEntryType.Submodule}
	aria-expanded={directory ? expanded : undefined}
	aria-current={selected ? 'true' : undefined}
	title={entry.name}
	onclick={activate}
	class={[
		'flex h-8 w-full items-center gap-1.5 pr-3 text-left text-(--text-body) text-sm outline-none hover-hover:bg-surface-hover focus-visible:focus-ring-inset focus-visible:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 max-md:pointer-coarse:h-11',
		selected && 'bg-surface-active text-(--text-primary)',
	]}
	style:padding-left={indent}
>
	<span
		class="flex size-4 shrink-0 items-center justify-center text-(--text-muted)"
	>
		{#if directory && expanded}
			<ChevronDown />
		{:else if directory}
			<ChevronRight />
		{/if}
	</span>
	<EntryIcon class="size-3.5 shrink-0 text-(--text-icon)" />
	<span
		class={[
			'min-w-0 flex-1 truncate',
			patch?.type === ServicePatchType.Delete && 'line-through',
		]}
	>
		{entry.name}
	</span>
	{#if patch}
		<PatchTypeBadge type={patch.type} />
	{/if}
</button>

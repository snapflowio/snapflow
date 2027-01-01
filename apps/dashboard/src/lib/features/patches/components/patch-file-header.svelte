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

interface PatchFileHeaderProps {
	path: string;
	canMark?: boolean;
	disabled?: boolean;
	children?: Snippet;
}
</script>

<script lang="ts">
import { ServicePatchType } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import { getPatchWorkspace } from '#lib/features/patches/state/patch-workspace.svelte.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import FileX from '~icons/keyline-icons/file-x-two-tone';
import PatchTypeBadge from './patch-type-badge.svelte';

let {
	path,
	canMark = true,
	disabled = false,
	children,
}: PatchFileHeaderProps = $props();

const workspace = getPatchWorkspace();
const patch = $derived(workspace.patch);
const markable = $derived(
	canMark && (patch === null || patch.type === ServicePatchType.Update)
);
</script>

<div
	class="flex min-h-12 shrink-0 items-center justify-between gap-2 border-border border-b px-4 py-2"
>
	<div class="flex min-w-0 items-center gap-2">
		<h3 class="min-w-0">
			<OverflowText
				text={path}
				class="font-mono text-(--text-primary) text-xs"
			/>
		</h3>
		{#if patch}
			<PatchTypeBadge type={patch.type} />
			{#if !patch.enabled}
				<Badge size="sm">Off</Badge>
			{/if}
		{/if}
	</div>
	{#if workspace.canWrite}
		<div class="flex shrink-0 items-center gap-1">
			{#if markable}
				<IconButton
					size="md"
					label="Mark for deletion"
					icon={FileX}
					disabled={disabled || workspace.marking.isPending}
					onclick={() => workspace.requestMark(path)}
				/>
			{/if}
			{#if patch}
				<IconButton
					size="md"
					label="Delete patch"
					icon={Bin2}
					{disabled}
					onclick={() => workspace.requestDelete(patch)}
				/>
			{/if}
			{@render children?.()}
		</div>
	{/if}
</div>

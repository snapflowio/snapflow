<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import HardDrive from '~icons/keyline-icons/hard-drive-two-tone';

interface FilesystemVolumesBarProps {
	notice?: string;
	volumePaths: readonly string[];
	onOpen: (path: string) => void;
}

let { notice, volumePaths, onOpen }: FilesystemVolumesBarProps = $props();
</script>

<div
	class="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-border border-b px-4 py-2 text-(--text-muted) text-xs"
>
	{#if notice}
		<p class="text-pretty">{notice}</p>
	{/if}
	{#if volumePaths.length > 0}
		<div class="flex min-w-0 flex-wrap items-center gap-1 md:ml-auto">
			{#each volumePaths as path (path)}
				<Chip
					size="compact"
					variant="secondary"
					leftIcon={HardDrive}
					aria-label={`Open volume ${path}`}
					class="max-w-full font-mono"
					onclick={() => onOpen(path)}
				>
					{path}
				</Chip>
			{/each}
		</div>
	{/if}
</div>

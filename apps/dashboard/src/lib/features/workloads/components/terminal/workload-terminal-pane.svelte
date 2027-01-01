<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ResourceOptionsBar from '#lib/components/resource/resource-options-bar.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SquareArrowUpRight from '~icons/keyline-icons/square-arrow-up-right-two-tone';

interface WorkloadTerminalPaneProps {
	title: string;
	url: string;
	onOpenInNewTab: () => void;
}

let { title, url, onOpenInNewTab }: WorkloadTerminalPaneProps = $props();
const hintId = $props.id();
</script>

{#snippet terminalTools()}
	<p id={hintId} class="mr-auto text-(--text-muted) text-xs">
		Press Escape, then Tab to leave the terminal.
	</p>
	<Chip onclick={onOpenInNewTab} leftIcon={SquareArrowUpRight}>
		Open in new tab
	</Chip>
{/snippet}

<div class="flex h-full min-h-0 flex-col">
	<ResourceOptionsBar extras={terminalTools} extrasAlign="end" />
	<iframe
		{title}
		aria-describedby={hintId}
		src={url}
		class="min-h-0 w-full flex-1 border-0 bg-bg"
		referrerpolicy="no-referrer"
	></iframe>
</div>

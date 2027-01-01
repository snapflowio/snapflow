<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { Collapsible } from 'bits-ui';
import type { Snippet } from 'svelte';
import { cn } from '#lib/utils/utils.ts';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';

interface DetailDisclosureProps {
	showLabel: string;
	hideLabel: string;
	open?: boolean;
	children: Snippet;
}

let {
	showLabel,
	hideLabel,
	open = $bindable(false),
	children,
}: DetailDisclosureProps = $props();
</script>

<Collapsible.Root bind:open class="flex flex-col">
	<Collapsible.Trigger
		class="flex h-8 w-fit cursor-pointer items-center gap-1.5 rounded-md text-(--text-muted) text-sm outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring"
	>
		<ChevronRight
			class={cn(
				'size-4 transition-transform duration-(--motion-quick) motion-reduce:transition-none',
				open && 'rotate-90'
			)}
		/>
		{open ? hideLabel : showLabel}
	</Collapsible.Trigger>
	<Collapsible.Content
		class="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"
	>
		<div class="mt-2">{@render children()}</div>
	</Collapsible.Content>
</Collapsible.Root>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export interface ResourceCrumbSibling {
	id: string;
	label: string;
	href: string;
	active: boolean;
}

interface ResourceCrumbSwitcherProps {
	label: string;
	siblings: readonly ResourceCrumbSibling[];
}

const MENU_WIDTH_CLASS = 'max-h-80 w-60';
</script>

<script lang="ts">
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { goto } from '$app/navigation';
import ChevronsUpDown from '~icons/keyline-icons/chevrons-up-down-two-tone';

let { label, siblings }: ResourceCrumbSwitcherProps = $props();
</script>

<DropdownMenu>
	<DropdownMenuTrigger>
		{#snippet child({ props })}
			<IconButton
				{...props}
				size="sm"
				{label}
				icon={ChevronsUpDown}
				class="shrink-0"
			/>
		{/snippet}
	</DropdownMenuTrigger>
	<DropdownMenuContent align="start" class={MENU_WIDTH_CLASS}>
		{#each siblings as sibling (sibling.id)}
			<DropdownMenuItem
				active={sibling.active}
				onSelect={() => void goto(sibling.href)}
			>
				<span class={MENU_LABEL_CLASS}>{sibling.label}</span>
			</DropdownMenuItem>
		{/each}
	</DropdownMenuContent>
</DropdownMenu>

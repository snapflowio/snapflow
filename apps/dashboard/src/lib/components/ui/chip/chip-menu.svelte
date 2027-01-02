<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ChipSize, ChipVariant } from './chip.svelte';

interface ChipMenuProps {
	label: string;
	actions: readonly ResourceRowAction[];
	icon?: IconComponent;
	variant?: ChipVariant;
	size?: ChipSize;
}

const MENU_SIDE_OFFSET = 4;
</script>

<script lang="ts">
import { hasVisibleRowActions } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActionItems from '#lib/components/resource/resource-row-action-items.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import Chip from './chip.svelte';

let {
	label,
	actions,
	icon,
	variant = 'secondary',
	size = 'compact',
}: ChipMenuProps = $props();
</script>

{#if hasVisibleRowActions(actions)}
	<DropdownMenu>
		<DropdownMenuTrigger>
			{#snippet child({ props })}
				<Chip
					{...props}
					{variant}
					{size}
					leftIcon={icon}
					rightIcon={ChevronDown}
				>
					{label}
				</Chip>
			{/snippet}
		</DropdownMenuTrigger>
		<DropdownMenuContent align="end" sideOffset={MENU_SIDE_OFFSET}>
			<ResourceRowActionItems {actions} />
		</DropdownMenuContent>
	</DropdownMenu>
{/if}

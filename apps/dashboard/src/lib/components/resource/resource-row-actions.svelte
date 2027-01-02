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
import {
	hasVisibleRowActions,
	MAX_QUICK_ROW_ACTIONS,
	type ResourceRowAction,
	visibleRowActions,
} from './resource-row-action.ts';

interface ResourceRowActionsProps {
	actions: readonly ResourceRowAction[];
	icon?: IconComponent;
	label: string;
	rowName?: string;
	quick?: readonly ResourceRowAction[];
}

const ROW_ACTIONS_SIDE_OFFSET = 4;
const SINGLE_CLICK = 1;
</script>

<script lang="ts">
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import IconButton, {
	iconButtonVariants,
} from '#lib/components/ui/icon-button.svelte';
import MoreHorizontal from '~icons/keyline-icons/more-horizontal-two-tone';
import ResourceRowActionItems from './resource-row-action-items.svelte';

let {
	actions,
	icon: Icon = MoreHorizontal,
	label,
	rowName,
	quick = [],
}: ResourceRowActionsProps = $props();

const hasVisibleActions = $derived(hasVisibleRowActions(actions));
const quickActions = $derived(
	visibleRowActions(quick).slice(0, MAX_QUICK_ROW_ACTIONS)
);
const triggerClass = iconButtonVariants({ variant: 'filled', size: 'md' });
</script>

{#if hasVisibleActions || quickActions.length > 0}
	<div class="flex items-center gap-1">
		{#each quickActions as action (action.label)}
			<IconButton
				size="md"
				label={rowName ? `${action.label} ${rowName}` : action.label}
				icon={action.icon}
				shortcut={action.shortcut}
				disabled={action.disabled}
				disabledReason={action.disabled === false
					? undefined
					: action.disabledReason}
				onclick={(event: MouseEvent) => {
					event.stopPropagation();
					if (event.detail > SINGLE_CLICK) return;
					action.onSelect();
				}}
			/>
		{/each}
		{#if hasVisibleActions}
			<DropdownMenu>
				<DropdownMenuTrigger>
					{#snippet child({ props })}
						<button
							{...props}
							type="button"
							aria-label={label}
							class={triggerClass}
						>
							<Icon class="size-4 shrink-0" />
						</button>
					{/snippet}
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" sideOffset={ROW_ACTIONS_SIDE_OFFSET}>
					<ResourceRowActionItems {actions} />
				</DropdownMenuContent>
			</DropdownMenu>
		{/if}
	</div>
{/if}

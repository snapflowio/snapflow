<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ProjectEnvironments } from '#lib/features/environments/state/project-environments.svelte.ts';

const MENU_WIDTH_CLASS = 'w-75';

interface EnvironmentSwitcherProps {
	environments: ProjectEnvironments;
	environmentId: string;
}
</script>

<script lang="ts">
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuLabel from '#lib/components/ui/dropdown-menu/dropdown-menu-label.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { goto } from '$app/navigation';
import ChevronsUpDown from '~icons/keyline-icons/chevrons-up-down-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

let { environments, environmentId }: EnvironmentSwitcherProps = $props();
</script>

<DropdownMenu>
	<DropdownMenuTrigger>
		{#snippet child({ props })}
			<IconButton
				{...props}
				size="sm"
				label="Switch environment"
				icon={ChevronsUpDown}
			/>
		{/snippet}
	</DropdownMenuTrigger>
	<DropdownMenuContent align="start" class={MENU_WIDTH_CLASS}>
		<DropdownMenuLabel>Environments</DropdownMenuLabel>
		{#each environments.all as environment (environment.id)}
			<DropdownMenuItem
				active={environment.id === environmentId}
				onSelect={() => void goto(environments.href(environment))}
			>
				<span class={MENU_LABEL_CLASS}>
					{environment.name}
					({environment.serviceCount + environment.sandboxCount})
				</span>
			</DropdownMenuItem>
		{/each}
		{#if environments.canWrite}
			<DropdownMenuSeparator />
			<DropdownMenuItem onSelect={environments.openCreate}>
				<Plus />
				<span class={MENU_LABEL_CLASS}>New environment</span>
			</DropdownMenuItem>
		{/if}
	</DropdownMenuContent>
</DropdownMenu>

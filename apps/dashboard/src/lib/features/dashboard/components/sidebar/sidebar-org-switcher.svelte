<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AuthOrganization } from '#lib/api/auth/organization.ts';

const SWITCH_ORGANIZATION_LABEL = 'Switch organization';
const FILTER_LABEL = 'Filter organizations';
const MENU_ITEM_SIZE = 'lg';
const MENU_SIDE = 'bottom';
const MENU_ALIGN = 'start';
const MENU_COLLAPSED_SIDE = 'right';
const MENU_COLLAPSED_ALIGN = 'start';

function compareOrganizations(
	left: AuthOrganization,
	right: AuthOrganization
): number {
	if (left.personal !== right.personal) return left.personal ? -1 : 1;
	return left.name.localeCompare(right.name);
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { mergeProps } from 'bits-ui';
import { watch } from 'runed';
import { setActiveOrganizationMutationOptions } from '#lib/api/auth/organization.ts';
import BrandMark from '#lib/components/brand/brand-mark.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuRadioGroup from '#lib/components/ui/dropdown-menu/dropdown-menu-radio-group.svelte';
import DropdownMenuRadioItem from '#lib/components/ui/dropdown-menu/dropdown-menu-radio-item.svelte';
import DropdownMenuSearchContent from '#lib/components/ui/dropdown-menu/dropdown-menu-search-content.svelte';
import { SEARCH_RESULT_PROPS } from '#lib/components/ui/dropdown-menu/dropdown-menu-search-input.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { DASHBOARD_ITEM_ICONS } from '#lib/features/dashboard/lib/navigation-item-details.ts';
import {
	ORG_SEARCH_THRESHOLD,
	SIDEBAR_COLLAPSED_FADE_CLASS,
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_MENU_CONTENT_CLASS,
	SIDEBAR_MENU_ICON_SLOT_CLASS,
	SIDEBAR_MENU_ITEM_CLASS,
	SIDEBAR_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { openCreateOrganization } from '#lib/features/organizations/lib/organization-dialogs.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import { cn } from '#lib/utils/utils.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import ChevronsUpDown from '~icons/keyline-icons/chevrons-up-down-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import SidebarAvatar from './sidebar-avatar.svelte';
import SidebarTooltip from './sidebar-tooltip.svelte';

const SettingsIcon = DASHBOARD_ITEM_ICONS.settings;

const auth = getAuth();
const sidebar = getSidebar();
let menuOpen = $state(false);
let filter = $state('');

const organizations = $derived(
	auth.organizations.toSorted(compareOrganizations)
);
const searchable = $derived(organizations.length > ORG_SEARCH_THRESHOLD);
const shownOrganizations = $derived(
	organizations.filter((organization) =>
		matchesSearch(filter, [organization.name])
	)
);
const activeName = $derived(
	auth.activeOrganization?.name ?? SWITCH_ORGANIZATION_LABEL
);

watch(
	() => menuOpen,
	(open) => {
		if (!open) filter = '';
	},
	{ lazy: true }
);

const switchOrganization = createMutation(() => ({
	...setActiveOrganizationMutationOptions(),
	onSuccess: async () => {
		await auth.refetch();
		await goto(resolve(Path.HOME));
	},
}));

function selectOrganization(organizationId: string): void {
	if (organizationId !== auth.activeOrganizationId) {
		switchOrganization.mutate(organizationId);
	}
}

function openCreate(): void {
	void openCreateOrganization();
}
</script>

{#snippet menuItems()}
	<DropdownMenuRadioGroup
		aria-label={SWITCH_ORGANIZATION_LABEL}
		value={auth.activeOrganizationId ?? ''}
		onValueChange={selectOrganization}
		class="flex max-h-60 flex-col overflow-y-auto"
	>
		{#each shownOrganizations as organization (organization.id)}
			<DropdownMenuRadioItem
				value={organization.id}
				size={MENU_ITEM_SIZE}
				class={SIDEBAR_MENU_ITEM_CLASS}
				disabled={switchOrganization.isPending}
				{...SEARCH_RESULT_PROPS}
			>
				<SidebarAvatar name={organization.name} />
				<span class={MENU_LABEL_CLASS}>{organization.name}</span>
			</DropdownMenuRadioItem>
		{/each}
	</DropdownMenuRadioGroup>
	{#if organizations.length === 0 && auth.organizationsFailed}
		<DropdownMenuItem
			size={MENU_ITEM_SIZE}
			class={SIDEBAR_MENU_ITEM_CLASS}
			closeOnSelect={false}
			onSelect={() => void auth.refetchOrganizations()}
		>
			<span class={MENU_LABEL_CLASS}>
				Couldn't load organizations. Try again
			</span>
		</DropdownMenuItem>
	{/if}
	<DropdownMenuSeparator />
	<DropdownMenuItem
		size={MENU_ITEM_SIZE}
		class={SIDEBAR_MENU_ITEM_CLASS}
		onSelect={openCreate}
	>
		<span class={SIDEBAR_MENU_ICON_SLOT_CLASS}>
			<Plus aria-hidden="true" />
		</span>
		<span class={MENU_LABEL_CLASS}>New organization</span>
	</DropdownMenuItem>
	<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
		{#snippet child({ props })}
			<a {...props} href={resolvePath(Path.SETTINGS)}>
				<span class={SIDEBAR_MENU_ICON_SLOT_CLASS}>
					<SettingsIcon aria-hidden="true" />
				</span>
				<span class={MENU_LABEL_CLASS}>Organization settings</span>
			</a>
		{/snippet}
	</DropdownMenuItem>
{/snippet}

<DropdownMenu bind:open={menuOpen}>
	<DropdownMenuTrigger>
		{#snippet child({ props: menuProps })}
			<SidebarTooltip label={activeName}>
				{#snippet child({ props: tooltipProps })}
					<button
						{...mergeProps(menuProps, tooltipProps)}
						type="button"
						aria-busy={switchOrganization.isPending || undefined}
						class={cn(
							SIDEBAR_ROW_CLASS,
							SIDEBAR_IDLE_CLASS,
							'w-auto shrink in-data-[collapsible=icon]:w-full in-data-[collapsible=icon]:shrink-0'
						)}
					>
						<BrandMark class={cn(SIDEBAR_ICON_CLASS, 'scale-125')} />
						<span class="sr-only">{SWITCH_ORGANIZATION_LABEL}</span>
						<span
							class={cn(
								'min-w-0 truncate text-(--text-primary)',
								SIDEBAR_COLLAPSED_FADE_CLASS
							)}
							>{activeName}</span
						>
						<ChevronsUpDown
							aria-hidden="true"
							class={cn(
								'-ml-1 size-3.5 shrink-0',
								SIDEBAR_COLLAPSED_FADE_CLASS
							)}
						/>
					</button>
				{/snippet}
			</SidebarTooltip>
		{/snippet}
	</DropdownMenuTrigger>
	{#if searchable}
		<DropdownMenuSearchContent
			label={SWITCH_ORGANIZATION_LABEL}
			placeholder={FILTER_LABEL}
			bind:search={filter}
			align={sidebar.collapsed ? MENU_COLLAPSED_ALIGN : MENU_ALIGN}
			side={sidebar.collapsed ? MENU_COLLAPSED_SIDE : MENU_SIDE}
			class={SIDEBAR_MENU_CONTENT_CLASS}
		>
			{#if shownOrganizations.length === 0}
				<p role="status" class="px-2 py-1.5 text-(--text-subtle) text-sm">
					No organizations match "{filter.trim()}"
				</p>
			{/if}
			<div role="menu" aria-label={SWITCH_ORGANIZATION_LABEL}>
				{@render menuItems()}
			</div>
		</DropdownMenuSearchContent>
	{:else}
		<DropdownMenuContent
			align={sidebar.collapsed ? MENU_COLLAPSED_ALIGN : MENU_ALIGN}
			side={sidebar.collapsed ? MENU_COLLAPSED_SIDE : MENU_SIDE}
			class={SIDEBAR_MENU_CONTENT_CLASS}
		>
			{@render menuItems()}
		</DropdownMenuContent>
	{/if}
</DropdownMenu>

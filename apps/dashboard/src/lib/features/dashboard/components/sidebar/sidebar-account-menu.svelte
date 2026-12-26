<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ACCOUNT_LABEL = 'Account';
const HELP_GROUP_LABEL = 'Help';
const ACCOUNT_GROUP_SUFFIX = 'account';
const HELP_GROUP_SUFFIX = 'help';
const EXTERNAL_TARGET = '_blank';
const EXTERNAL_REL = 'noopener noreferrer';
const MENU_ITEM_SIZE = 'lg';
const MENU_SIDE = 'top';
const MENU_ALIGN = 'start';
const MENU_COLLAPSED_SIDE = 'right';
const MENU_COLLAPSED_ALIGN = 'end';
</script>

<script lang="ts">
import Accessibility from '@lucide/svelte/icons/accessibility';
import BookOpen from '@lucide/svelte/icons/book-open';
import Cookie from '@lucide/svelte/icons/cookie';
import FileX from '@lucide/svelte/icons/file-x';
import Flag from '@lucide/svelte/icons/flag';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import LogOut from '@lucide/svelte/icons/log-out';
import { openConsentSettings } from '@snapflow/consent';
import { createMutation } from '@tanstack/svelte-query';
import { DropdownMenu as DropdownMenuPrimitive } from 'bits-ui';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { getPublicConfig, getWebsiteLinks } from '#lib/api/public-config.ts';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuLabel from '#lib/components/ui/dropdown-menu/dropdown-menu-label.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { openAbuseReport } from '#lib/features/abuse/lib/abuse-report-dialog.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { DASHBOARD_ITEM_ICONS } from '#lib/features/dashboard/lib/navigation-item-details.ts';
import {
	SIDEBAR_MENU_CONTENT_CLASS,
	SIDEBAR_MENU_ITEM_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import SidebarAvatar from './sidebar-avatar.svelte';
import SidebarMenuTrigger from './sidebar-menu-trigger.svelte';

interface MenuLink {
	id: keyof typeof DASHBOARD_ITEM_ICONS;
	label: string;
	path: Path;
}

const ACCOUNT_LINKS: readonly MenuLink[] = [
	{ id: 'account', label: 'Profile', path: Path.ACCOUNT },
	{ id: 'accountSecurity', label: 'Security', path: Path.ACCOUNT_SECURITY },
	{ id: 'invitations', label: 'Invitations', path: Path.INVITATIONS },
	{ id: 'accountCheck', label: 'Account check', path: Path.ACCOUNT_CHECK },
];

const auth = getAuth();
const sidebar = getSidebar();
const signingOut = createMutation(() => signOutMutationOptions());
const { abuseHref, accessibilityHref, cancelHref, docsHref } =
	getWebsiteLinks();
const { analytics } = getPublicConfig();
const menuId = $props.id();
const accountLabelId = `${menuId}-${ACCOUNT_GROUP_SUFFIX}`;
const helpLabelId = `${menuId}-${HELP_GROUP_SUFFIX}`;

const accountEmail = $derived(auth.user?.email?.trim() ?? '');
const accountName = $derived(
	auth.user?.name?.trim() || accountEmail || ACCOUNT_LABEL
);

function signOutOfAccount(): void {
	if (!signingOut.isPending) signingOut.mutate();
}
</script>

{#snippet pageLink(link: MenuLink)}
	{const Icon = $derived(DASHBOARD_ITEM_ICONS[link.id])}
	<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
		{#snippet child({ props })}
			<a {...props} href={resolvePath(link.path)}>
				<Icon aria-hidden="true" />
				<span class={MENU_LABEL_CLASS}>{link.label}</span>
			</a>
		{/snippet}
	</DropdownMenuItem>
{/snippet}

<DropdownMenu>
	<SidebarMenuTrigger name={accountName} purpose={ACCOUNT_LABEL} />
	<DropdownMenuContent
		align={sidebar.collapsed ? MENU_COLLAPSED_ALIGN : MENU_ALIGN}
		side={sidebar.collapsed ? MENU_COLLAPSED_SIDE : MENU_SIDE}
		class={`${SIDEBAR_MENU_CONTENT_CLASS} min-w-72`}
	>
		{#if accountEmail}
			<div class="flex min-w-0 items-center gap-2 px-2 py-1.5">
				<SidebarAvatar name={accountName} />
				<div class="flex min-w-0 flex-col">
					<span class="truncate font-medium text-(--text-primary) text-sm">
						{accountName}
					</span>
					{#if accountName !== accountEmail}
						<span class="truncate text-(--text-subtle) text-xs">
							{accountEmail}
						</span>
					{/if}
				</div>
			</div>
			<DropdownMenuSeparator />
		{/if}
		<DropdownMenuPrimitive.Group aria-labelledby={accountLabelId}>
			<DropdownMenuLabel id={accountLabelId}>{ACCOUNT_LABEL}</DropdownMenuLabel>
			{#each ACCOUNT_LINKS as link (link.id)}
				{@render pageLink(link)}
			{/each}
		</DropdownMenuPrimitive.Group>
		<DropdownMenuSeparator />
		<DropdownMenuPrimitive.Group aria-labelledby={helpLabelId}>
			<DropdownMenuLabel id={helpLabelId}>{HELP_GROUP_LABEL}</DropdownMenuLabel>
			<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
				{#snippet child({ props })}
					<a
						{...props}
						href={docsHref}
						target={EXTERNAL_TARGET}
						rel={EXTERNAL_REL}
					>
						<BookOpen aria-hidden="true" />
						<span class={MENU_LABEL_CLASS}>Documentation</span>
					</a>
				{/snippet}
			</DropdownMenuItem>
			<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
				{#snippet child({ props })}
					<a {...props} href={SUPPORT_HREF}>
						<LifeBuoy aria-hidden="true" />
						<span class={MENU_LABEL_CLASS}>Support</span>
					</a>
				{/snippet}
			</DropdownMenuItem>
			<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
				{#snippet child({ props })}
					<a
						{...props}
						href={accessibilityHref}
						target={EXTERNAL_TARGET}
						rel={EXTERNAL_REL}
					>
						<Accessibility aria-hidden="true" />
						<span class={MENU_LABEL_CLASS}>Accessibility</span>
					</a>
				{/snippet}
			</DropdownMenuItem>
			<DropdownMenuItem
				size={MENU_ITEM_SIZE}
				class={SIDEBAR_MENU_ITEM_CLASS}
				onSelect={() => openAbuseReport(abuseHref)}
			>
				<Flag aria-hidden="true" />
				<span class={MENU_LABEL_CLASS}>Report abuse</span>
			</DropdownMenuItem>
			{#if analytics}
				<DropdownMenuItem
					size={MENU_ITEM_SIZE}
					class={SIDEBAR_MENU_ITEM_CLASS}
					onSelect={openConsentSettings}
				>
					<Cookie aria-hidden="true" />
					<span class={MENU_LABEL_CLASS}>Cookie settings</span>
				</DropdownMenuItem>
			{/if}
			<DropdownMenuItem size={MENU_ITEM_SIZE} class={SIDEBAR_MENU_ITEM_CLASS}>
				{#snippet child({ props })}
					<a
						{...props}
						href={cancelHref}
						target={EXTERNAL_TARGET}
						rel={EXTERNAL_REL}
					>
						<FileX aria-hidden="true" />
						<span class={MENU_LABEL_CLASS}
							>Cancel or withdraw from contract</span
						>
					</a>
				{/snippet}
			</DropdownMenuItem>
		</DropdownMenuPrimitive.Group>
		<DropdownMenuSeparator />
		<DropdownMenuItem
			size={MENU_ITEM_SIZE}
			class={SIDEBAR_MENU_ITEM_CLASS}
			onSelect={signOutOfAccount}
		>
			<LogOut aria-hidden="true" />
			<span class={MENU_LABEL_CLASS}>Sign out</span>
		</DropdownMenuItem>
	</DropdownMenuContent>
</DropdownMenu>

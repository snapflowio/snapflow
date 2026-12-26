<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const BRAND_MARK_SIZE = 24;
const EXTERNAL_TARGET = '_blank';
const EXTERNAL_REL = 'noopener noreferrer';
const SUPPORT_LABEL = 'Support';
const DOCUMENTATION_LABEL = 'Documentation';
const CLOSE_LABEL = 'Close navigation';
const MAIN_VIEW_KEY = 'main';
const SLIDE_OFFSET = 12;
const PANE_DIRECTION = 1;
const MAIN_DIRECTION = -1;
</script>

<script lang="ts">
import BookOpen from '@lucide/svelte/icons/book-open';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import X from '@lucide/svelte/icons/x';
import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { fly } from 'svelte/transition';
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import BrandMark from '#lib/components/brand/brand-mark.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { MotionToken, motionDuration } from '#lib/components/ui/motion.ts';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import {
	SIDEBAR_COLLAPSED_FADE_CLASS,
	SIDEBAR_COLLAPSIBLE,
	SIDEBAR_DIVIDER_CLASS,
	SIDEBAR_FOOTER_ICON_CLASS,
	SIDEBAR_FOOTER_LABEL_CLASS,
	SIDEBAR_FOOTER_LINK_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getDashboardNavigation } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';
import { resolve } from '$app/paths';
import SidebarAccountMenu from './sidebar-account-menu.svelte';
import SidebarNav from './sidebar-nav.svelte';
import SidebarOrgSwitcher from './sidebar-org-switcher.svelte';
import SidebarPaneHeader from './sidebar-pane-header.svelte';
import SidebarSearch from './sidebar-search.svelte';
import SidebarTooltip from './sidebar-tooltip.svelte';
import SidebarTrigger from './sidebar-trigger.svelte';

const navigation = getDashboardNavigation();
const sidebar = getSidebar();
const { docsHref } = getWebsiteLinks();
const pane = $derived(navigation.pane);
const viewKey = $derived(pane?.label ?? MAIN_VIEW_KEY);

function slide(node: Element) {
	return fly(node, {
		x: SLIDE_OFFSET * (pane ? PANE_DIRECTION : MAIN_DIRECTION),
		duration: prefersReducedMotion.current
			? 0
			: motionDuration(MotionToken.STANDARD),
		easing: cubicOut,
	});
}
</script>

<aside
	aria-label="Sidebar"
	data-state={sidebar.state}
	data-collapsible={sidebar.collapsed ? SIDEBAR_COLLAPSIBLE : undefined}
	class="flex h-full w-full min-w-0 flex-col overflow-hidden bg-bg"
>
	<div class="flex shrink-0 items-center justify-between gap-2 p-2 md:pt-2.5">
		<div
			class="group/brand relative flex size-8 shrink-0 items-center justify-center"
		>
			<a
				href={resolve(Path.HOME)}
				aria-label="Snapflow"
				class={cn(
					'flex items-center rounded-sm outline-none transition-opacity duration-(--motion-quick) focus-visible:focus-ring',
					sidebar.collapsed &&
						'group-hover/brand:opacity-0 group-has-[button:focus-visible]/brand:opacity-0'
				)}
			>
				<BrandMark size={BRAND_MARK_SIZE} />
			</a>
			{#if sidebar.collapsed}
				<div
					class="absolute inset-0 opacity-0 transition-opacity duration-(--motion-quick) focus-within:opacity-100 group-hover/brand:opacity-100"
				>
					<SidebarTrigger />
				</div>
			{/if}
		</div>
		{#if !sidebar.isMobile}
			<div
				inert={sidebar.collapsed}
				class={cn('flex shrink-0 items-center', SIDEBAR_COLLAPSED_FADE_CLASS)}
			>
				<SidebarTrigger />
			</div>
		{:else}
			<IconButton
				variant="ghost"
				size="md"
				label={CLOSE_LABEL}
				icon={X}
				tooltip={false}
				onclick={sidebar.closeMobile}
			/>
		{/if}
	</div>
	<div class="flex shrink-0 flex-col gap-1 px-2 pt-2">
		<SidebarOrgSwitcher />
		<SidebarSearch />
	</div>
	{#key viewKey}
		<div class="flex min-h-0 flex-1 flex-col" in:slide>
			{#if pane}
				<SidebarPaneHeader {pane} />
			{/if}
			<SidebarNav />
		</div>
	{/key}
	<div class="flex shrink-0 flex-col gap-1.5 p-2">
		{#if !pane}
			<div aria-hidden="true" class={SIDEBAR_DIVIDER_CLASS}></div>
			<SidebarTooltip label={SUPPORT_LABEL}>
				{#snippet child({ props })}
					<a {...props} href={SUPPORT_HREF} class={SIDEBAR_FOOTER_LINK_CLASS}>
						<LifeBuoy aria-hidden="true" class={SIDEBAR_FOOTER_ICON_CLASS} />
						<span class={SIDEBAR_FOOTER_LABEL_CLASS}>{SUPPORT_LABEL}</span>
					</a>
				{/snippet}
			</SidebarTooltip>
			<SidebarTooltip label={DOCUMENTATION_LABEL}>
				{#snippet child({ props })}
					<a
						{...props}
						href={docsHref}
						target={EXTERNAL_TARGET}
						rel={EXTERNAL_REL}
						class={SIDEBAR_FOOTER_LINK_CLASS}
					>
						<BookOpen aria-hidden="true" class={SIDEBAR_FOOTER_ICON_CLASS} />
						<span class={SIDEBAR_FOOTER_LABEL_CLASS}
							>{DOCUMENTATION_LABEL}</span
						>
					</a>
				{/snippet}
			</SidebarTooltip>
			<div aria-hidden="true" class={SIDEBAR_DIVIDER_CLASS}></div>
		{/if}
		<SidebarAccountMenu />
	</div>
</aside>

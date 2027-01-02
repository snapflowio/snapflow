<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CLOSE_LABEL = 'Close navigation';
const MAIN_VIEW_KEY = 'main';
const SLIDE_OFFSET = 12;
const PANE_DIRECTION = 1;
const MAIN_DIRECTION = -1;
</script>

<script lang="ts">
import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { fly } from 'svelte/transition';
import { MotionToken, motionDuration } from '#lib/components/ui/motion.ts';
import { SIDEBAR_COLLAPSIBLE } from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getDashboardNavigation } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import X from '~icons/keyline-icons/x-two-tone';
import SidebarAction from './sidebar-action.svelte';
import SidebarFind from './sidebar-find.svelte';
import SidebarFooter from './sidebar-footer.svelte';
import SidebarNav from './sidebar-nav.svelte';
import SidebarOrgSwitcher from './sidebar-org-switcher.svelte';
import SidebarPaneHeader from './sidebar-pane-header.svelte';
import SidebarStatus from './sidebar-status.svelte';

const navigation = getDashboardNavigation();
const sidebar = getSidebar();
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
	<div
		class="flex min-h-14 shrink-0 items-center gap-0.5 px-3 md:mt-2 in-data-[collapsible=icon]:mb-1 in-data-[collapsible=icon]:flex-col in-data-[collapsible=icon]:pt-3.5"
	>
		<SidebarOrgSwitcher />
		<div class="ml-auto flex shrink-0 items-center gap-0.5">
			<SidebarFind />
			{#if sidebar.isMobile}
				<SidebarAction
					label={CLOSE_LABEL}
					icon={X}
					onclick={sidebar.closeMobile}
				/>
			{/if}
		</div>
	</div>
	{#key viewKey}
		<div class="flex min-h-0 flex-1 flex-col" in:slide>
			{#if pane}
				<SidebarPaneHeader {pane} />
			{/if}
			<SidebarNav />
		</div>
	{/key}
	<SidebarStatus />
	<SidebarFooter />
</aside>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const EXTERNAL_LINK = {
	target: '_blank',
	rel: 'noopener noreferrer',
} as const;
</script>

<script lang="ts">
import { DISCORD_URL } from '@snapflow/schemas/common/constants/support.constants';
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import Discord from '#lib/components/icons/discord.svelte';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import BookOpen from '~icons/keyline-icons/book-open-two-tone';
import Lifebuoy from '~icons/keyline-icons/lifebuoy-two-tone';
import SidebarAccountMenu from './sidebar-account-menu.svelte';
import SidebarAction from './sidebar-action.svelte';
import SidebarTrigger from './sidebar-trigger.svelte';

const sidebar = getSidebar();
const { docsHref } = getWebsiteLinks();
</script>

<div
	class="flex shrink-0 items-center gap-0.5 px-3 pt-1.5 pb-3 in-data-[collapsible=icon]:flex-col"
>
	<SidebarAccountMenu />
	<SidebarAction
		label="Documentation"
		icon={BookOpen}
		href={docsHref}
		{...EXTERNAL_LINK}
	/>
	<SidebarAction label="Email support" icon={Lifebuoy} href={SUPPORT_HREF} />
	<SidebarAction
		label="Join our Discord"
		icon={Discord}
		href={DISCORD_URL}
		{...EXTERNAL_LINK}
	/>
	{#if !sidebar.isMobile}
		<div class="ml-auto in-data-[collapsible=icon]:ml-0">
			<SidebarTrigger />
		</div>
	{/if}
</div>

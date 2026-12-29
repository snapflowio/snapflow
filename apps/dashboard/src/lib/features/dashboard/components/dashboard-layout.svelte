<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PALETTE_KEY = 'k';
const SIDEBAR_KEY = 'b';
const PIXEL_SUFFIX = 'px';
const SESSION_REPLACEMENT_DELAY_MS = 1000;

const ASIDE_CLASS =
	'flex flex-col overflow-hidden bg-surface-1 outline-none max-lg:fixed max-lg:inset-0 max-lg:z-(--z-modal) lg:relative lg:w-[var(--aside-width,400px)] lg:shrink-0 lg:rounded-2xl lg:border lg:border-(--border-subtle) lg:shadow-xs';
</script>

<script lang="ts">
import { useQueryClient } from '@tanstack/svelte-query';
import { watch } from 'runed';
import type { Snippet } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { MediaQuery } from 'svelte/reactivity';
import {
	type AuthSession,
	fetchCurrentSession,
} from '#lib/api/auth/session.ts';
import { breakpointQuery } from '#lib/components/layouts/breakpoints.ts';
import { MAIN_CONTENT_ID } from '#lib/components/layouts/main-content.ts';
import { dashboardAside } from '#lib/components/page/page-aside.svelte.ts';
import PageBanner from '#lib/components/page-banner/page-banner.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SessionExpired from '#lib/features/auth/components/session-expired.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import PageBannerSources from '#lib/features/dashboard/components/page-banner-sources.svelte';
import { SIDEBAR_NAVIGATION_ID } from '#lib/features/dashboard/lib/sidebar-constants.ts';
import {
	DashboardNavigation,
	setDashboardNavigation,
} from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import {
	GlobalCommands,
	setGlobalCommands,
} from '#lib/features/dashboard/state/global-commands.svelte.ts';
import {
	PaletteRecents,
	setPaletteRecents,
} from '#lib/features/dashboard/state/palette-recents.svelte.ts';
import {
	SidebarState,
	setSidebar,
} from '#lib/features/dashboard/state/sidebar.svelte.ts';
import {
	Attention,
	setAttention,
} from '#lib/features/home/state/attention.svelte.ts';
import TermsUpdateGate from '#lib/features/legal/components/terms-update-gate.svelte';
import {
	OrganizationPermission,
	setOrganizationPermission,
} from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { WalletProvisioning } from '#lib/features/wallet/state/wallet-provisioning.svelte.ts';
import { openNotificationSocket } from '#lib/integrations/notifications/notification-connection.ts';
import { resolvePath } from '#lib/routing/paths.ts';
import { afterNavigate } from '$app/navigation';
import MobileNavBar from './sidebar/mobile-nav-bar.svelte';
import Sidebar from './sidebar/sidebar.svelte';
import SkipToContent from './skip-to-content.svelte';

interface DashboardLayoutProps {
	readonly children: Snippet;
}

let { children }: DashboardLayoutProps = $props();

const auth = getAuth();
setOrganizationPermission(new OrganizationPermission());
let mainContent = $state<HTMLElement>();
const navigation = setDashboardNavigation(new DashboardNavigation());
const sidebar = setSidebar(new SidebarState());
const commands = setGlobalCommands(new GlobalCommands());
setAttention(new Attention());
const paletteRecents = setPaletteRecents(new PaletteRecents());
new WalletProvisioning();
let sessionExpired = $state(false);
const queryClient = useQueryClient();
const userId = $derived(auth.user?.id);
const aside = $derived(dashboardAside.current);
const asideFillsScreen = new MediaQuery(breakpointQuery('max-lg'));
const pageCovered = $derived(aside !== null && asideFillsScreen.current);
let commandPalette = $state.raw<Promise<
	typeof import('./command-palette.svelte')
> | null>(null);

const focusWhenCovering: Attachment<HTMLElement> = (element) => {
	if (pageCovered && !element.contains(document.activeElement)) {
		element.focus({ preventScroll: true });
	}
};

watch(
	() => commands.paletteOpen,
	(open) => {
		if (open) {
			commandPalette ??= import('./command-palette.svelte').catch((error) => {
				commandPalette = null;
				throw error;
			});
		}
	}
);

watch(
	() => sidebar.isMobile,
	() => sidebar.closeMobile(),
	{ lazy: true }
);

commands.register({
	id: 'command-palette',
	label: 'Search',
	key: PALETTE_KEY,
	mod: true,
	allowInEditable: true,
	run: commands.togglePalette,
});
commands.register({
	id: 'toggle-sidebar',
	label: 'Toggle sidebar',
	key: SIDEBAR_KEY,
	mod: true,
	allowInEditable: false,
	run: sidebar.toggle,
});

afterNavigate(({ to }) => {
	sidebar.navigated();
	if (!to) return;
	const visited = navigation.pageAt(to.url.pathname);
	if (visited) {
		paletteRecents.remember({
			id: visited.path,
			label: visited.label,
			href: resolvePath(visited.path),
			scope: null,
		});
	}
});

async function confirmSession(): Promise<void> {
	let session: AuthSession | null;
	try {
		session = await fetchCurrentSession();
		if (!session) {
			await new Promise((resolve) =>
				setTimeout(resolve, SESSION_REPLACEMENT_DELAY_MS)
			);
			session = await fetchCurrentSession();
		}
	} catch {
		await auth.refetch();
		return;
	}
	if (session) await Promise.all([auth.refetch(), auth.refetchOrganizations()]);
	else sessionExpired = true;
}

$effect(() => {
	if (!userId) return;
	return openNotificationSocket(queryClient, auth.activeOrganizationId, {
		onSessionRejected: () => void confirmSession(),
	});
});
provideModalContext();
</script>

<svelte:window onkeydowncapture={commands.handleKeydown} />
<svelte:document {@attach sidebar.attachDocument} />

<TermsUpdateGate>
	<div
		inert={sessionExpired}
		class="workspace-root flex h-dvh w-full flex-col overflow-hidden bg-bg md:flex-row"
	>
		<div inert={pageCovered} class="contents">
			<SkipToContent targetId={MAIN_CONTENT_ID} target={mainContent} />
			{#if sidebar.isMobile}
				<MobileNavBar />
			{:else}
				<div
					id={SIDEBAR_NAVIGATION_ID}
					class="relative h-full min-w-0 shrink-0 transition-[width] duration-(--motion-standard) ease-(--ease-standard) motion-reduce:transition-none"
					style:width={`${sidebar.width}${PIXEL_SUFFIX}`}
				>
					<Sidebar />
				</div>
			{/if}
		</div>
		<div class="flex min-h-0 min-w-0 flex-1 flex-row gap-x-2 md:py-2 md:pr-2">
			<main
				bind:this={mainContent}
				id={MAIN_CONTENT_ID}
				tabindex="-1"
				inert={pageCovered}
				class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-1 outline-none md:rounded-2xl md:border md:border-(--border-subtle) md:shadow-xs"
			>
				<PageBanner />
				<PageBannerSources />
				<div class="relative flex min-h-0 flex-1 flex-col">
					{@render children()}
				</div>
			</main>
			{#if aside}
				<aside
					{@attach focusWhenCovering}
					aria-label={aside.label}
					tabindex="-1"
					class={ASIDE_CLASS}
					style:--aside-width={aside.width === undefined
						? undefined
						: `${aside.width}${PIXEL_SUFFIX}`}
				>
					{@render aside.content()}
				</aside>
			{/if}
		</div>
	</div>
	{#if commandPalette}
		{#await commandPalette then { default: CommandPalette }}
			<CommandPalette />
		{/await}
	{/if}
	{#if sessionExpired}
		<SessionExpired />
	{/if}
</TermsUpdateGate>

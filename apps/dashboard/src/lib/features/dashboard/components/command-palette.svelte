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
import type { DashboardNavigationItemView } from '#lib/features/dashboard/lib/navigation-groups.ts';

interface PaletteCommand {
	id: string;
	label: string;
	icon: IconComponent;
	detail?: string;
	keywords?: readonly string[];
	shortcut?: readonly string[];
	opensScope?: boolean;
	run: () => void;
}

const ACTIONS_GROUP = 'Actions';
const RECENT_GROUP = 'Recent';
const PAGES_GROUP = 'Pages';
const RESULTS_GROUP = 'Results';
const BACKSPACE_KEY = 'Backspace';
const PALETTE_HALF_WIDTH = 'min(280px, 50% - 16px)';
const DEFAULT_PLACEHOLDER = 'Search pages, projects, services and sandboxes';
const SEARCH_FAILED_MESSAGE = 'The search failed. Try again.';
const SCOPE_SEPARATOR = '›';
const TRAIL_SEPARATOR = ` ${SCOPE_SEPARATOR} `;
const ITEM_CLASS =
	'group flex h-9 w-full cursor-pointer scroll-my-1.5 items-center gap-2 rounded-lg px-2 text-left text-sm outline-none transition-none data-disabled:pointer-events-none data-selected:bg-surface-active data-disabled:opacity-50';
const GROUP_HEADING_CLASS =
	'flex scroll-mt-1.5 items-center px-2 py-1.5 font-medium text-(--text-subtle) text-xs';
const LEGEND_CLASS = 'flex items-center gap-1.5';
</script>

<script lang="ts">
import { Command, Dialog } from 'bits-ui';
import { sidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	DOUBLE_FRAME_INNER_CLASS,
	DOUBLE_FRAME_OUTER_CLASS,
} from '#lib/components/ui/chip/chip-chrome.ts';
import Kbd from '#lib/components/ui/kbd.svelte';
import {
	ANIMATION_CLASSES,
	OVERLAY_ANIMATION_DURATION_CLASS,
} from '#lib/components/ui/modal/modal-animation.ts';
import { scrollEdges } from '#lib/components/ui/overflow/scroll-fade.ts';
import { rankCommands } from '#lib/features/dashboard/lib/command-ranking.ts';
import {
	CREATE_COMMANDS,
	createCommandHref,
} from '#lib/features/dashboard/lib/create-commands.ts';
import { DASHBOARD_ITEM_ICONS } from '#lib/features/dashboard/lib/navigation-item-details.ts';
import {
	PALETTE_SCOPES,
	type PaletteScopeItem,
} from '#lib/features/dashboard/lib/palette-scopes.ts';
import { SIDEBAR_SHORTCUT } from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getDashboardNavigation } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import { getGlobalCommands } from '#lib/features/dashboard/state/global-commands.svelte.ts';
import {
	getPaletteRecents,
	type PaletteRecent,
} from '#lib/features/dashboard/state/palette-recents.svelte.ts';
import { PaletteSearch } from '#lib/features/dashboard/state/palette-search.svelte.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import { cn } from '#lib/utils/utils.ts';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import FileText from '~icons/keyline-icons/file-text-two-tone';
import LoaderCircle from '~icons/keyline-icons/loader-circle-two-tone';
import PanelLeft from '~icons/keyline-icons/panel-left-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import Search from '~icons/keyline-icons/search-two-tone';
import X from '~icons/keyline-icons/x-two-tone';

const navigation = getDashboardNavigation();
const commands = getGlobalCommands();
const sidebar = getSidebar();
const palette = new PaletteSearch();
const recents = getPaletteRecents();

let input = $state<HTMLElement | null>(null);

const searching = $derived(palette.search.trim().length > 0);
const scoped = $derived(palette.activeScope);
function visit(recent: PaletteRecent): () => void {
	return () => {
		recents.remember(recent);
		void goto(recent.href);
	};
}

function navigationCommand(
	item: DashboardNavigationItemView,
	...parents: readonly (string | null)[]
): PaletteCommand {
	const trail = parents.filter((parent) => parent !== null);
	const landing = item.subs?.find(({ path }) => path === item.path);
	return {
		id: item.path,
		label: item.label,
		icon: DASHBOARD_ITEM_ICONS[item.id],
		detail: trail.join(TRAIL_SEPARATOR) || undefined,
		keywords: landing ? [...trail, landing.label] : trail,
		run: visit({
			id: item.path,
			label: item.label,
			href: resolvePath(item.path),
			scope: null,
		}),
	};
}

function scopeItemCommand(item: PaletteScopeItem): PaletteCommand {
	return {
		id: item.id,
		label: item.label,
		icon: PALETTE_SCOPES[item.scope].icon,
		run: visit({
			id: item.id,
			label: item.label,
			href: item.href,
			scope: item.scope,
		}),
	};
}

const actionCommands: readonly PaletteCommand[] = $derived([
	...Object.values(CREATE_COMMANDS)
		.filter((command) => navigation.permission.can(command.permission))
		.map((command) => ({
			id: command.id,
			label: command.label,
			icon: Plus,
			run: () => void goto(createCommandHref(command)),
		})),
	...(sidebar.isMobile
		? [
				{
					id: 'toggle-sidebar',
					label: 'Toggle sidebar',
					icon: PanelLeft,
					shortcut: SIDEBAR_SHORTCUT,
					run: sidebar.toggle,
				},
			]
		: []),
]);

const scopeCommands: readonly PaletteCommand[] = $derived(
	palette.scopes.map((scope) => ({
		id: `scope-${scope.id}`,
		label: `Search ${scope.label.toLowerCase()}`,
		icon: scope.icon,
		keywords: [scope.label],
		opensScope: true,
		run: () => palette.enter(scope.id),
	}))
);

const pages = $derived(navigation.allPages.flatMap((group) => group.items));
const pagePaths: ReadonlySet<string> = $derived(
	new Set(pages.map(({ path }) => path))
);
const pageCommands: readonly PaletteCommand[] = $derived([
	...navigation.allPages.flatMap((group) =>
		group.items.map((item) => navigationCommand(item, group.label))
	),
	...pages.flatMap(({ label, subs = [] }) =>
		subs
			.filter(({ path }) => !pagePaths.has(path))
			.map((sub) => navigationCommand(sub, label))
	),
	...navigation.areas.flatMap((area) =>
		area.groups.flatMap((group) =>
			group.items.flatMap((item) =>
				item.subs
					? item.subs.map((sub) =>
							navigationCommand(sub, area.label, item.label)
						)
					: [navigationCommand(item, area.label, group.label)]
			)
		)
	),
]);

const paneCommands: readonly PaletteCommand[] = $derived(
	(sidebarPane.current?.groups ?? []).flatMap((group) =>
		group.items.flatMap(({ icon, subs, ...item }) =>
			(subs ?? [item]).map(({ href, label }) => ({
				id: href,
				label,
				icon,
				detail: searching ? sidebarPane.current?.label : undefined,
				keywords: group.label ? [group.label] : undefined,
				run: () => void goto(href),
			}))
		)
	)
);

const pagesById = $derived(
	new Map(pageCommands.map((command) => [command.id, command]))
);

const recentCommands: readonly PaletteCommand[] = $derived(
	recents.current
		.filter(({ href }) => href !== page.url.pathname)
		.map((recent) => {
			const scope = recent.scope ? PALETTE_SCOPES[recent.scope] : null;
			const visited = pagesById.get(recent.id);
			return {
				id: `recent-${recent.href}`,
				label: recent.label,
				icon: scope?.icon ?? visited?.icon ?? FileText,
				detail: scope?.label ?? visited?.detail,
				run: visit(recent),
			};
		})
);

const scopeGroups = $derived(
	palette.results.map(({ scope, items }) => ({
		id: scope.id,
		heading: scope.label,
		items: items.map(scopeItemCommand),
	}))
);

const groups = $derived.by(() => {
	if (scoped) {
		return scopeGroups.filter((group) => group.items.length > 0);
	}
	if (searching) {
		return [
			{
				id: RESULTS_GROUP,
				heading: RESULTS_GROUP,
				items: rankCommands(
					[
						...paneCommands,
						...actionCommands,
						...scopeCommands,
						...pageCommands,
					],
					palette.search
				),
			},
			...scopeGroups,
		].filter((group) => group.items.length > 0);
	}
	return [
		{ id: RECENT_GROUP, heading: RECENT_GROUP, items: recentCommands },
		{
			id: PAGES_GROUP,
			heading: sidebarPane.current?.label ?? PAGES_GROUP,
			items: paneCommands,
		},
		{ id: ACTIONS_GROUP, heading: ACTIONS_GROUP, items: actionCommands },
	].filter((group) => group.items.length > 0);
});

const emptyMessage = $derived.by(() => {
	if (palette.fetching) return 'Searching…';
	if (palette.failed) return SEARCH_FAILED_MESSAGE;
	const term = palette.search.trim();
	return term ? `No results for “${term}”` : 'Nothing to show yet';
});
const resultCount = $derived(
	groups.reduce((total, group) => total + group.items.length, 0)
);
const statusMessage = $derived.by(() => {
	if (!(searching || scoped)) return '';
	if (palette.fetching || palette.failed || resultCount === 0) {
		return emptyMessage;
	}
	return pluralize(resultCount, 'result');
});
const placeholder = $derived(scoped?.placeholder ?? DEFAULT_PLACEHOLDER);
const busy = $derived((searching || scoped !== null) && palette.fetching);
const escapeHint = $derived(scoped || searching ? 'Clear' : 'Close');

function handleOpenChange(open: boolean): void {
	commands.paletteOpen = open;
	if (!open) palette.reset();
}

function runCommand(command: PaletteCommand): void {
	if (command.opensScope) {
		command.run();
		return;
	}
	handleOpenChange(false);
	command.run();
}

function stepBack(): boolean {
	if (palette.search) {
		palette.search = '';
		return true;
	}
	if (palette.scope) {
		palette.scope = null;
		return true;
	}
	return false;
}

function handleEscape(event: KeyboardEvent): void {
	if (stepBack()) event.preventDefault();
}

function leaveScope(): void {
	palette.scope = null;
	input?.focus();
}

function dismiss(): void {
	if (stepBack()) input?.focus();
	else handleOpenChange(false);
}

function handleInputKeydown(event: KeyboardEvent): void {
	if (event.key === BACKSPACE_KEY && !palette.search && palette.scope) {
		event.preventDefault();
		palette.scope = null;
	}
}
</script>

<Dialog.Root open={commands.paletteOpen} onOpenChange={handleOpenChange}>
	<Dialog.Portal>
		<Dialog.Overlay
			class={cn(
				'fixed inset-0 z-(--z-modal) bg-black/70',
				ANIMATION_CLASSES,
				OVERLAY_ANIMATION_DURATION_CLASS
			)}
		/>
		<Dialog.Content aria-label="Search" onEscapeKeydown={handleEscape}>
			{#snippet child({ props })}
				<div
					{...props}
					class={cn(
						'fixed top-4 z-(--z-modal) w-[min(560px,calc(100%-32px))] -translate-x-1/2 outline-none md:top-[15%]',
						DOUBLE_FRAME_OUTER_CLASS,
						ANIMATION_CLASSES,
						OVERLAY_ANIMATION_DURATION_CLASS
					)}
					style:left={`clamp(calc(16px + ${PALETTE_HALF_WIDTH}), calc(var(--content-offset) / 2 + 50%), calc(100% - 16px - ${PALETTE_HALF_WIDTH}))`}
				>
					<Dialog.Title class="sr-only">Search</Dialog.Title>
					<div class={DOUBLE_FRAME_INNER_CLASS}>
						<Command.Root label="Search" shouldFilter={false} loop>
							<div
								class="flex h-11 cursor-text items-center gap-2 border-border border-b px-3.5"
							>
								{#if busy}
									<LoaderCircle
										class="size-4 shrink-0 text-(--text-subtle) animate-spin motion-reduce:animate-none"
									/>
								{:else}
									<Search
										aria-hidden="true"
										class="size-4 shrink-0 text-(--text-subtle)"
									/>
								{/if}
								{#if scoped}
									<span
										class="inline-flex h-6.5 shrink-0 items-center gap-2 rounded-lg bg-surface-active pr-0.5 pl-2 text-(--text-primary) text-xs"
									>
										{scoped.label}
										<span aria-hidden="true" class="text-(--text-subtle)">
											{SCOPE_SEPARATOR}
										</span>
										<button
											type="button"
											aria-label={`Leave ${scoped.label} search`}
											class="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-(--text-icon) outline-none hover-hover:text-(--text-primary) focus-visible:focus-ring-inset"
											onclick={leaveScope}
										>
											<X aria-hidden="true" class="size-3" />
										</button>
									</span>
								{/if}
								<Command.Input
									bind:ref={input}
									bind:value={palette.search}
									{placeholder}
									aria-label={placeholder}
									onkeydown={handleInputKeydown}
									class="h-11 min-w-0 flex-1 cursor-text bg-transparent text-(--text-primary) text-base caret-(--accent) outline-none placeholder:text-(--text-subtle) md:text-sm"
								/>
								<button
									type="button"
									aria-label={escapeHint}
									class="-mr-1.5 hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--text-subtle) outline-none focus-visible:focus-ring-inset pointer-coarse:flex"
									onclick={dismiss}
								>
									<X aria-hidden="true" class="size-4" />
								</button>
							</div>
							<Command.List
								{@attach scrollEdges}
								class="scroll-fade scrollbar-none max-h-[min(420px,calc(80dvh-96px))] overflow-y-auto overflow-x-hidden overscroll-contain p-1.5"
							>
								<Command.Viewport>
									<Command.Empty
										class="flex items-center justify-center px-4 py-6 text-(--text-subtle) text-sm"
									>
										{emptyMessage}
									</Command.Empty>
									{#each groups as group, index (group.id)}
										<Command.Group class={index > 0 ? 'mt-2' : undefined}>
											{#if group.id !== RESULTS_GROUP}
												<Command.GroupHeading class={GROUP_HEADING_CLASS}>
													{group.heading}
												</Command.GroupHeading>
											{/if}
											<Command.GroupItems class="flex flex-col gap-px">
												{#each group.items as command (command.id)}
													<Command.Item
														value={command.id}
														onSelect={() => runCommand(command)}
														class={ITEM_CLASS}
													>
														<command.icon
															class="size-4 shrink-0 text-(--text-subtle) group-data-selected:text-(--accent)"
														/>
														<span
															class="min-w-0 flex-1 truncate text-(--text-body) group-data-selected:text-(--text-primary)"
														>
															{command.label}
														</span>
														{#if command.shortcut}
															<Kbd keys={command.shortcut} class="shrink-0" />
														{:else if command.opensScope}
															<ChevronRight
																class="size-3.5 shrink-0 text-(--text-subtle)"
															/>
														{:else if command.detail}
															<span
																class="max-w-[45%] shrink-0 truncate text-(--text-subtle) text-xs"
															>
																{command.detail}
															</span>
														{/if}
													</Command.Item>
												{/each}
											</Command.GroupItems>
										</Command.Group>
									{/each}
								</Command.Viewport>
							</Command.List>
							{#if palette.failed && groups.length > 0}
								<p class="px-3.5 py-1.5 text-(--text-subtle) text-xs">
									{SEARCH_FAILED_MESSAGE}
								</p>
							{/if}
							<p role="status" class="sr-only">{statusMessage}</p>
						</Command.Root>
						<div
							class="flex h-9 items-center justify-between border-border border-t px-3.5 text-(--text-subtle) text-xs pointer-coarse:hidden"
						>
							<span class={LEGEND_CLASS}>
								<Kbd keys={['up', 'down']} />
								Navigate
							</span>
							<span class="flex items-center gap-3">
								<span class={LEGEND_CLASS}>
									<Kbd keys={['enter']} />
									Open
								</span>
								<span class={LEGEND_CLASS}>
									<Kbd keys={['esc']} />
									{escapeHint}
								</span>
							</span>
						</div>
					</div>
				</div>
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

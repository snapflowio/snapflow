<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import Plus from '~icons/keyline-icons/plus-two-tone';
import { CollectionView } from './collection-view.ts';
import type { ResourceCrumb } from './resource-breadcrumbs.svelte';
import type {
	ResourceFilterConfig,
	ResourceFilterTag,
	ResourceSearchConfig,
	ResourceSegment,
	ResourceSortConfig,
} from './resource-options.ts';

export interface ResourceCreateAction {
	label: string;
	onSelect?: () => void;
	disabled?: boolean;
	disabledReason?: string;
}

export interface ResourceHeaderViews {
	options: readonly ResourceSegment[];
	value: string;
	onChange: (value: string) => void;
	label?: string;
}

export interface ResourceHeaderLayout {
	view: CollectionView;
	onChange: (view: CollectionView) => void;
}

export interface ResourceHeaderProps {
	title?: string;
	breadcrumbs?: readonly ResourceCrumb[];
	titleControls?: Snippet;
	summary?: string;
	info?: string;
	filterTags?: readonly ResourceFilterTag[];
	onClearFilters?: () => void;
	search?: ResourceSearchConfig;
	views?: ResourceHeaderViews;
	trailing?: Snippet;
	filter?: ResourceFilterConfig;
	sort?: ResourceSortConfig;
	layout?: ResourceHeaderLayout;
	actions?: readonly HeaderAction[];
	create?: ResourceCreateAction;
	pending?: boolean;
}

type ToolbarMenu = 'filter' | 'sort';

const CREATE_ACTION_ID = 'create';

function createHeaderAction(create: ResourceCreateAction): HeaderAction {
	return {
		id: CREATE_ACTION_ID,
		kind: 'primary',
		label: create.label,
		icon: Plus,
		onSelect: create.onSelect,
		disabled: create.disabled,
		disabledReason: create.disabledReason,
	};
}
</script>

<script lang="ts">
import { MediaQuery } from 'svelte/reactivity';
import { breakpointQuery } from '#lib/components/layouts/breakpoints.ts';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import HeaderPendingBar from '#lib/components/page/header-pending-bar.svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { pageHeaderStart } from '#lib/components/page/page-header-start.svelte.ts';
import {
	PAGE_TOOLBAR_CLASS,
	PAGE_TOOLBAR_TITLE_CLASS,
} from '#lib/components/page/page-layout.ts';
import CollectionViewToggle from './collection-view-toggle.svelte';
import ResourceFilterChips from './filter/resource-filter-chips.svelte';
import ResourceFilterControl from './filter/resource-filter-control.svelte';
import ResourceBreadcrumbs from './resource-breadcrumbs.svelte';
import ResourceSearchField from './resource-search-field.svelte';
import ResourceSortMenu from './resource-sort-menu.svelte';
import ResourceViewSwitch from './resource-view-switch.svelte';

let {
	title,
	breadcrumbs = [],
	titleControls,
	summary,
	info,
	filterTags = [],
	onClearFilters,
	search,
	views,
	trailing,
	filter,
	sort,
	layout,
	actions = [],
	create,
	pending = false,
}: ResourceHeaderProps = $props();

let openMenu = $state<ToolbarMenu | null>(null);
const isDesktop = new MediaQuery(breakpointQuery('md'));

$effect(() => pageHeaderStart.claim());

const allActions = $derived<readonly HeaderAction[]>(
	create ? [...actions, createHeaderAction(create)] : actions
);
const primaryActions = $derived(
	allActions.filter((action) => action.kind === 'primary')
);
const secondaryActions = $derived(
	allActions.filter((action) => action.kind !== 'primary')
);
const showsSort = $derived(
	Boolean(sort) && (!isDesktop.current || layout?.view === CollectionView.Grid)
);
const viewCounts = $derived(
	views?.options.flatMap(({ count }) => count ?? []) ?? []
);
const visibleViews = $derived(
	viewCounts.length > 0 && viewCounts.every((count) => count === 0)
		? undefined
		: views
);
const hasFilters = $derived(
	Boolean(search || visibleViews || filter || layout || showsSort) ||
		filterTags.length > 0
);
const actionsFitTitle = $derived(Boolean(title) && !(hasFilters || trailing));
const titleActions = $derived(actionsFitTitle ? allActions : primaryActions);
const hasTools = $derived(
	!actionsFitTitle && (Boolean(trailing) || secondaryActions.length > 0)
);

function menuOpenChange(menu: ToolbarMenu) {
	return (open: boolean) => {
		if (open) openMenu = menu;
		else if (openMenu === menu) openMenu = null;
	};
}
</script>

{#snippet filters()}
	{#if search}
		<ResourceSearchField
			value={search.value}
			onValueChange={search.onChange}
			placeholder={search.placeholder}
			aria-label={search.ariaLabel ?? search.placeholder}
			class="@4xl/toolbar:max-w-76 @4xl/toolbar:flex-[1_1_10rem]"
		/>
	{/if}
	{#if visibleViews}
		<ResourceViewSwitch
			options={visibleViews.options}
			value={visibleViews.value}
			onChange={visibleViews.onChange}
			aria-label={visibleViews.label}
		/>
	{/if}
	{#if filter}
		<ResourceFilterControl
			{filter}
			open={openMenu === 'filter'}
			onOpenChange={menuOpenChange('filter')}
		/>
	{/if}
	{#if sort && showsSort}
		<ResourceSortMenu
			{sort}
			open={openMenu === 'sort'}
			onOpenChange={menuOpenChange('sort')}
		/>
	{/if}
	{#if layout}
		<CollectionViewToggle view={layout.view} onChange={layout.onChange} />
	{/if}
{/snippet}

<header class={[PAGE_TOOLBAR_CLASS, '@container/toolbar']}>
	<div
		class="flex w-full min-w-0 items-center gap-x-6 gap-y-2 @max-4xl/toolbar:flex-wrap"
	>
		<div
			class={[
				'flex items-center gap-x-3 @max-4xl/toolbar:w-full',
				title ? 'shrink-0' : 'min-w-0',
			]}
		>
			{@render pageHeaderStart.content?.()}
			{#if title}
				<h1 class={PAGE_TOOLBAR_TITLE_CLASS}>{title}</h1>
			{:else}
				<h1 class="sr-only">{breadcrumbs.at(-1)?.label}</h1>
				<ResourceBreadcrumbs crumbs={breadcrumbs} />
			{/if}
			{#if info}
				<InfoTooltip content={info} />
			{/if}
			{@render titleControls?.()}
			{#if summary}
				<p
					class="min-w-0 shrink-999 truncate text-(--text-muted) text-sm @max-5xl/toolbar:hidden"
				>
					{summary}
				</p>
			{/if}
			{#if titleActions.length > 0}
				<HeaderActionCluster
					actions={titleActions}
					size="compact"
					class="ml-auto shrink-0 @4xl/toolbar:hidden"
				/>
			{/if}
		</div>
		{#if hasFilters}
			<div
				class="flex min-w-0 flex-[1_1_auto] items-center gap-2 @max-4xl/toolbar:flex-wrap"
			>
				{@render filters()}
				{#if filterTags.length > 0}
					<div
						class="flex min-w-0 items-center gap-2 overflow-x-auto scrollbar-none @max-4xl/toolbar:order-last @max-4xl/toolbar:w-full"
					>
						<ResourceFilterChips {filterTags} {onClearFilters} />
					</div>
				{/if}
			</div>
		{/if}
		<div
			class={[
				'ml-auto flex min-w-0 max-w-full items-center gap-4 @4xl/toolbar:shrink-0',
				!hasTools && '@max-4xl/toolbar:hidden',
			]}
		>
			<HeaderActionCluster
				actions={secondaryActions}
				leading={trailing}
				size="compact"
			/>
			{#if primaryActions.length > 0}
				<HeaderActionCluster
					actions={primaryActions}
					size="compact"
					class="@max-4xl/toolbar:hidden"
				/>
			{/if}
		</div>
	</div>
	<HeaderPendingBar {pending} />
</header>

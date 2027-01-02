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
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { ResourceCrumb } from './resource-breadcrumbs.svelte';

interface ResourceWorkspaceProps {
	breadcrumbs: readonly ResourceCrumb[];
	title: string;
	query?: ViewedQuery;
	status?: Snippet;
	actions?: readonly HeaderAction[];
	trailing?: Snippet;
	children: Snippet;
}
</script>

<script lang="ts">
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import {
	PAGE_BODY_SCROLL_CLASS,
	PAGE_FILL_COLUMN_CLASS,
	PAGE_TOOLBAR_CLASS,
} from '#lib/components/page/page-layout.ts';
import Resource from './resource.svelte';
import ResourceBreadcrumbs from './resource-breadcrumbs.svelte';
import { resourceWorkspacePage } from './resource-workspace-page.svelte.ts';

let {
	breadcrumbs,
	title,
	query,
	status,
	actions,
	trailing,
	children,
}: ResourceWorkspaceProps = $props();

const page = $derived(resourceWorkspacePage.current);
const crumbs = $derived<readonly ResourceCrumb[]>(
	page
		? [...breadcrumbs, ...(page.back ? [page.back] : []), { label: page.label }]
		: breadcrumbs
);
</script>

<Resource>
	<h1 class="sr-only">{page ? `${page.label} · ${title}` : title}</h1>
	<header
		class={[
			PAGE_TOOLBAR_CLASS,
			'@container/workspace-header flex-wrap gap-y-2',
		]}
	>
		<div
			class="flex min-w-0 grow basis-80 items-center gap-x-3 gap-y-2 @max-lg/workspace-header:basis-full @max-lg/workspace-header:flex-wrap"
		>
			<ResourceBreadcrumbs {crumbs} />
			{#if page}
				<InfoTooltip content={page.description} />
			{/if}
			{#if status}
				<div class="flex shrink-0 items-center gap-1.5">
					{@render status()}
				</div>
			{/if}
		</div>
		<div
			class="ml-auto flex max-w-full shrink-0 flex-wrap items-center gap-x-4 gap-y-2"
		>
			{#if page?.actions}
				<div class="flex flex-wrap items-center gap-2 empty:hidden">
					{@render page.actions()}
				</div>
			{/if}
			<HeaderActionCluster size="compact" {actions} leading={trailing} />
		</div>
	</header>
	<div class={PAGE_BODY_SCROLL_CLASS} {@attach keyboardScroll}>
		<div class={PAGE_FILL_COLUMN_CLASS}>
			{#if query?.isError && query.data !== undefined}
				<RefreshNotice retrying={query.isFetching} onRetry={query.refetch} />
			{/if}
			{@render children()}
		</div>
	</div>
</Resource>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	WIDGET_SKELETON_ROWS,
	type WidgetQuery,
} from '#lib/features/home/lib/home-widgets.ts';
import WidgetError from './widget-error.svelte';
import WidgetNotice from './widget-notice.svelte';

interface WidgetStateProps {
	query: WidgetQuery;
	resource: string;
	locked?: string | null;
	empty?: boolean;
	emptyTitle?: string;
	emptyDescription?: string;
	loading?: Snippet;
	children: Snippet;
}

let {
	query,
	resource,
	locked = null,
	empty = false,
	emptyTitle,
	emptyDescription,
	loading,
	children,
}: WidgetStateProps = $props();
</script>

{#if locked}
	<WidgetNotice title={locked} />
{:else if query.data === undefined && query.isError}
	<WidgetError
		{resource}
		retrying={query.isFetching}
		onRetry={() => void query.refetch()}
	/>
{:else if query.data === undefined}
	{#if loading}
		{@render loading()}
	{:else}
		<Skeleton class="h-6" repeat={WIDGET_SKELETON_ROWS} fade />
	{/if}
{:else if empty && emptyTitle}
	<WidgetNotice title={emptyTitle} description={emptyDescription} />
{:else}
	{@render children()}
{/if}

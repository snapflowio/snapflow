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

interface SettingsPageProps {
	title: string;
	description?: string;
	actions?: readonly HeaderAction[];
	trailing?: Snippet;
	query?: ViewedQuery;
	dirty?: boolean;
	onDiscard?: () => void;
	children: Snippet;
}
</script>

<script lang="ts">
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import { useUnsavedChanges } from './unsaved-changes.svelte.ts';

let {
	title,
	description,
	actions,
	trailing,
	query,
	dirty = false,
	onDiscard,
	children,
}: SettingsPageProps = $props();

useUnsavedChanges(() => ({ dirty, discard: onDiscard }));
</script>

<PageColumn {title} {description} {actions} {trailing}>
	{#if query?.isError && query.data !== undefined}
		<RefreshNotice retrying={query.isFetching} onRetry={query.refetch} />
	{/if}
	{@render children()}
</PageColumn>

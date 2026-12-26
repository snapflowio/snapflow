<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { LogLines } from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';
import type { ClassValue } from 'svelte/elements';
import LogViewer, {
	LOG_REFRESH_FAILED_MESSAGE,
	type LogViewerStatus,
} from '#lib/components/log-viewer/log-viewer.svelte';

interface BuildLogViewerProps {
	query: CreateQueryResult<LogLines, unknown>;
	building: boolean;
	filename: string;
	class?: ClassValue;
}

let {
	query,
	building,
	filename,
	class: className,
}: BuildLogViewerProps = $props();

let following = $state(true);
const lines = $derived(query.data?.lines.map(({ text }) => text) ?? []);
const status: LogViewerStatus = $derived.by(() => {
	if (query.isLoadingError) return 'error';
	return query.isPending || building ? 'waiting' : 'ready';
});
</script>

<LogViewer
	{lines}
	{status}
	{filename}
	following={building && following}
	onToggleFollow={building ? () => (following = !following) : undefined}
	errorMessage="The build logs could not be loaded"
	notice={query.isRefetchError ? LOG_REFRESH_FAILED_MESSAGE : undefined}
	noticeRetrying={query.isFetching}
	onNoticeRetry={query.refetch}
	class={className}
/>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ApiError, LogLines } from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';
import type { Snippet } from 'svelte';
import type { WorkloadLogFilters } from '#lib/features/workloads/state/workload-log-filters.svelte.ts';

interface WorkloadLogsPaneProps {
	logs: {
		readonly filters: WorkloadLogFilters;
		readonly lines: readonly string[];
		readonly followError?: string | null;
		readonly query: Pick<
			CreateQueryResult<LogLines, ApiError>,
			'data' | 'error' | 'isError' | 'isFetching' | 'isPending' | 'refetch'
		>;
	};
	filename: string;
	emptyMessage: string;
	source?: Snippet;
}
</script>

<script lang="ts">
import {
	LOG_SINCE_PRESETS,
	LOG_TAIL_PRESETS,
} from '@snapflow/schemas/log/constants/log.constants';
import LogViewer, {
	LOG_REFRESH_FAILED_MESSAGE,
	type LogViewerStatus,
} from '#lib/components/log-viewer/log-viewer.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { formatCount } from '#lib/utils/format.ts';
import Clock from '~icons/keyline-icons/clock-two-tone';

const TAIL_OPTIONS = LOG_TAIL_PRESETS.map((lines) => ({
	value: String(lines),
	label: `${formatCount(lines)} lines`,
}));

let { logs, filename, emptyMessage, source }: WorkloadLogsPaneProps = $props();

const filters = $derived(logs.filters);
const status: LogViewerStatus = $derived.by(() => {
	if (logs.query.isError && logs.query.data === undefined) return 'error';
	return logs.query.isPending ? 'waiting' : 'ready';
});
const stale = $derived(logs.query.isError && status !== 'error');
const notice = $derived.by(() => {
	if (stale) return LOG_REFRESH_FAILED_MESSAGE;
	return logs.followError
		? `Live logs are reconnecting. ${logs.followError}`
		: undefined;
});

function toggleFollow(): void {
	filters.following = !filters.following;
	if (filters.following) void logs.query.refetch();
}
</script>

{#snippet toolbar()}
	{@render source?.()}
	<ChipDropdown
		size="compact"
		aria-label="Time range"
		options={LOG_SINCE_PRESETS}
		value={filters.since}
		onChange={(value: string) => {
			filters.since = value;
		}}
	/>
	<ChipDropdown
		size="compact"
		aria-label="Number of lines"
		options={TAIL_OPTIONS}
		value={String(filters.tail)}
		onChange={(value: string) => {
			filters.tail = Number(value);
		}}
	/>
	<IconButton
		size="md"
		icon={Clock}
		label={filters.timestamps ? 'Hide timestamps' : 'Show timestamps'}
		onclick={() => {
			filters.timestamps = !filters.timestamps;
		}}
	/>
{/snippet}

<div class="relative min-h-[480px] flex-1">
	<div class="absolute inset-0 flex">
		<LogViewer
			lines={logs.lines}
			{status}
			errorMessage={logs.query.error?.message}
			{notice}
			noticeRetrying={logs.query.isFetching}
			onNoticeRetry={stale ? logs.query.refetch : undefined}
			{emptyMessage}
			{filename}
			bind:query={filters.search}
			filters={toolbar}
			following={filters.following}
			onToggleFollow={toggleFollow}
			class="w-full"
		/>
	</div>
</div>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import {
	diskCleanupRunning,
	freeMachineDiskSpaceMutationOptions,
	machineDiskCleanupQueryOptions,
} from '#lib/api/machines/disk-cleanup.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import LogViewer from '#lib/components/log-viewer/log-viewer.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	diskCleanupLogLines,
	diskCleanupStatus,
	diskCleanupSummary,
	freeDiskSpaceCopy,
} from '#lib/features/machines/lib/detail/disk-cleanup.ts';
import HardDrive from '~icons/keyline-icons/hard-drive-two-tone';

const CLEANUP_INFO =
	'Snapflow deletes cached data on its own when the disk fills up. Free disk space deletes all of it now.';
const CLEANUP_FILENAME = 'snapflow-disk-cleanup.txt';
const NEVER_RUN =
	'Cached images, build caches and runtime templates that no workload uses are deleted, and the result shows here.';

interface MachineDiskCleanupSectionProps {
	machineId: string;
	canWrite: boolean;
}

let { machineId, canWrite }: MachineDiskCleanupSectionProps = $props();

const query = createQuery(() => machineDiskCleanupQueryOptions(machineId));
const free = createMutation(() =>
	freeMachineDiskSpaceMutationOptions(machineId)
);
const cleanup = $derived(query.data?.cleanup ?? null);
const running = $derived(diskCleanupRunning(cleanup));
const status = $derived(cleanup ? diskCleanupStatus(cleanup) : null);
const summary = $derived(cleanup ? diskCleanupSummary(cleanup) : null);
const lines = $derived(cleanup ? diskCleanupLogLines(cleanup) : []);

watch(
	() => status?.label,
	(label, previous) => {
		if (label && previous) announcer.announce(`Disk cleanup: ${label}`);
	}
);

function requestCleanup(): void {
	void confirm({
		...freeDiskSpaceCopy,
		action: () => free.mutateAsync(),
	});
}
</script>

{#snippet actions()}
	{#if cleanup}
		<Timestamp
			value={cleanup.finishedAt ?? cleanup.requestedAt}
			class="text-(--text-subtle) text-sm"
		/>
		<Badge size="sm" variant={status?.variant}>
			{status?.label}
		</Badge>
	{/if}
	{#if canWrite && query.data}
		<Chip
			variant="secondary"
			size="compact"
			loading={running || free.isPending}
			disabledReason={running ? 'A cleanup is already running' : null}
			onclick={requestCleanup}
		>
			Free disk space
		</Chip>
	{/if}
{/snippet}

<SectionCard title="Disk cleanup" info={CLEANUP_INFO} {actions}>
	<QueryView {query} errorMessage="Couldn't load the disk cleanup">
		{#if cleanup}
			{#if summary}
				<p class="text-(--text-subtle) text-sm">{summary}</p>
			{/if}
			{#if cleanup.errorMessage}
				<p class="text-(--text-error) text-sm">{cleanup.errorMessage}</p>
			{/if}
			<LogViewer
				{lines}
				status={running ? 'waiting' : 'ready'}
				filename={CLEANUP_FILENAME}
				class="h-64"
			/>
		{:else}
			<StatusBlock
				bordered
				icon={HardDrive}
				title="No disk cleanup yet"
				description={NEVER_RUN}
			/>
		{/if}
	</QueryView>
</SectionCard>

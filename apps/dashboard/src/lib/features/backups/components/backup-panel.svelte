<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BackupKind, RecurringBackup } from '#lib/api/backups.ts';

export interface BackupFile {
	key: string;
	name: string;
	sizeBytes: number;
	modifiedAt: string;
	encrypted: boolean;
}

interface BackupPanelProps {
	kind: BackupKind;
	backup: RecurringBackup;
	title: string;
	destinationName: string;
	canRestore: boolean;
	runHref: ((deploymentId: string) => string) | null;
	onRestore: (file: BackupFile) => void;
	onClose: () => void;
}

const DOWNLOAD_PENDING_REASON = 'Preparing a download';
const NEVER_LABEL = 'Never';
const OFF_LABEL = 'Off';
const META_SEPARATOR = ' · ';
</script>

<script lang="ts">
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import {
	createMutation,
	createQuery,
	keepPreviousData,
} from '@tanstack/svelte-query';
import { Debounced, watch } from 'runed';
import {
	backupDownloadMutationOptions,
	backupFilesQueryOptions,
	backupRunsQueryOptions,
} from '#lib/api/backups.ts';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Badge from '#lib/components/ui/badge.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	missingAlertLabel,
	retentionLabel,
} from '#lib/features/backups/lib/backup-copy.ts';
import RunList from '#lib/features/deployments/components/run-list.svelte';
import { SEARCH_DEBOUNCE_MILLISECONDS } from '#lib/routing/search-params.svelte.ts';
import { cronLabel } from '#lib/utils/cron.ts';
import { pluralize } from '#lib/utils/text.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';

let {
	kind,
	backup,
	title,
	destinationName,
	canRestore,
	runHref,
	onRestore,
	onClose,
}: BackupPanelProps = $props();

let search = $state('');
const debouncedSearch = new Debounced(
	() => search.trim(),
	SEARCH_DEBOUNCE_MILLISECONDS
);
const filesQuery = createQuery(() => ({
	...backupFilesQueryOptions(kind, backup.id, debouncedSearch.current),
	placeholderData: keepPreviousData,
}));
watch(
	() => (filesQuery.isPlaceholderData ? undefined : filesQuery.data),
	(found) => {
		if (!(found && debouncedSearch.current)) return;
		announcer.announce(`${pluralize(found.files.length, 'file')} found`);
	}
);

const runsQuery = createQuery(() => backupRunsQueryOptions(kind, backup.id));
const download = createMutation(() =>
	backupDownloadMutationOptions(kind, backup.id)
);

function downloadFile(file: BackupFile): void {
	download.mutate(file.key, {
		onSuccess: (url) => window.location.assign(url),
	});
}
</script>

<ResourceDetailsPanel open {title} width="wide" {onClose}>
	<div class="@container pb-4">
		<StatGroup variant="plain" columns={2} label="Backup details">
			<Stat
				size="sm"
				label="Schedule"
				value={cronLabel(backup.cronExpression)}
			/>
			<Stat size="sm" label="Time zone" value={backup.timezone} />
			<Stat size="sm" label="Next run">
				{#if backup.nextRunAt}
					<Timestamp value={backup.nextRunAt} />
				{:else}
					<span class="text-(--text-muted)">{OFF_LABEL}</span>
				{/if}
			</Stat>
			<Stat size="sm" label="Last backup">
				{#if backup.lastSucceededAt}
					<Timestamp value={backup.lastSucceededAt} />
				{:else}
					<span class="text-(--text-muted)">{NEVER_LABEL}</span>
				{/if}
			</Stat>
			<Stat size="sm" label="Destination" value={destinationName} />
			<Stat size="sm" label="Folder" value={backup.prefix} />
			<Stat size="sm" label="Files kept" value={retentionLabel(backup)} />
			<Stat
				size="sm"
				label="Missing backup alert"
				value={missingAlertLabel(backup)}
			/>
		</StatGroup>
	</div>
	<PanelSection title="Files">
		<ChipInput
			type="search"
			aria-label="Search files"
			placeholder="Search files"
			bind:value={search}
		/>
		<QueryView
			query={filesQuery}
			errorMessage={filesQuery.error?.message ?? "Couldn't load the files"}
			loadingMessage="Loading files"
			variant="inline"
		>
			{#snippet children({ files, truncated })}
				<ul class="flex flex-col">
					{#each files as file (file.key)}
						<li class="flex min-w-0 items-center gap-3 py-2">
							<span class="flex min-w-0 flex-1 flex-col">
								<span
									class="truncate font-mono text-(--text-primary) text-xs"
									title={file.key}
								>
									{file.name}
								</span>
								<span class="text-(--text-muted) text-xs tabular-nums">
									{formatBytes(file.sizeBytes)}{META_SEPARATOR}<Timestamp
										value={file.modifiedAt}
									/>
								</span>
							</span>
							{#if file.encrypted}
								<Badge size="sm">Encrypted</Badge>
							{/if}
							{#if canRestore}
								<ResourceRowActions
									label={`Actions for ${file.name}`}
									rowName={file.name}
									quick={[
										{
											icon: RotateCcw,
											label: 'Restore',
											onSelect: () => onRestore(file),
										},
										{
											icon: Download,
											label: 'Download',
											disabled: download.isPending,
											disabledReason: DOWNLOAD_PENDING_REASON,
											onSelect: () => downloadFile(file),
										},
									]}
									actions={[]}
								/>
							{/if}
						</li>
					{:else}
						<li class="text-(--text-muted) text-sm">
							{debouncedSearch.current
								? 'No file matches your search.'
								: 'No files yet. They appear here after the first backup.'}
						</li>
					{/each}
				</ul>
				{#if truncated}
					<p class="text-(--text-muted) text-xs">
						More files exist. Search to find older ones.
					</p>
				{/if}
			{/snippet}
		</QueryView>
	</PanelSection>
	<PanelSection title="Recent runs">
		<RunList query={runsQuery} {runHref} emptyMessage="No runs yet." />
	</PanelSection>
</ResourceDetailsPanel>

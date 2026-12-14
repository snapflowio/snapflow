<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Sandbox, Volume } from '@snapflow/api-client';

const NEVER_BACKED_UP = 'Never';
const RESTORE_NOTE =
	'To restore a backup, delete the deployment (its volumes are kept), then restore the volume from Volumes and deploy again with it.';

interface DeploymentBackupsProps {
	sandbox: Sandbox;
	canWrite: boolean;
}

interface MountedVolume {
	volume: Volume;
	mountPath: string;
}
</script>

<script lang="ts">
import DatabaseBackup from '@lucide/svelte/icons/database-backup';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { sandboxBackupMutationOptions } from '#lib/api/sandboxes/sandboxes.ts';
import {
	allVolumesQueryOptions,
	updateVolumeMutationOptions,
} from '#lib/api/volumes.ts';
import DetailSection from '#lib/components/detail/detail-section.svelte';
import EmptyState from '#lib/components/empty-state.svelte';
import FeedbackState from '#lib/components/feedback-state.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	AUTOMATIC_BACKUP_DESCRIPTION,
	AUTOMATIC_BACKUP_LABEL,
} from '#lib/features/volumes/lib/volume-backup.ts';

let { sandbox, canWrite }: DeploymentBackupsProps = $props();

const submission = new IdempotentSubmission();
const volumes = createQuery(() => allVolumesQueryOptions());
const update = createMutation(() => updateVolumeMutationOptions());
const backup = createMutation(() =>
	sandboxBackupMutationOptions(sandbox.id, submission)
);

const mounted = $derived.by((): MountedVolume[] => {
	const byId = new Map(
		(volumes.data ?? []).map((volume) => [volume.id, volume])
	);
	return (sandbox.volumes ?? []).flatMap((attachment) => {
		const volume = byId.get(attachment.volumeId);
		return volume ? [{ volume, mountPath: attachment.mountPath }] : [];
	});
});
</script>

{#snippet backUpNow()}
	<Chip
		size="compact"
		variant="secondary"
		leftIcon={DatabaseBackup}
		loading={backup.isPending}
		disabled={!canWrite || mounted.length === 0}
		onclick={() => backup.mutate()}
	>
		Back up now
	</Chip>
{/snippet}

<PageColumn width="settings">
	<DetailSection title="Volumes" action={backUpNow} separated={false}>
		{#if volumes.isPending}
			<Skeleton class="h-48 rounded-2xl" repeat={2} label="Loading volumes" />
		{:else if volumes.isError}
			<FeedbackState
				tone="error"
				message="Couldn't load the volumes"
				error={volumes.error}
				onRetry={() => void volumes.refetch()}
			/>
		{:else if mounted.length === 0}
			<EmptyState
				icon={HardDrive}
				title="No volumes"
				description="This app keeps no data on volumes."
			/>
		{:else}
			<div class="flex flex-col gap-6">
				{#each mounted as { volume, mountPath } (volume.id)}
					<SettingsSection>
						<SettingsResourceRow
							title={volume.name}
							meta={mountPath}
							icon={HardDrive}
						>
							{#snippet badge()}
								<ResourceStateBadge state={volume.backupState} />
							{/snippet}
						</SettingsResourceRow>
						<SettingsRow label="Size">
							{#snippet control()}
								<span class="text-(--text-primary) text-sm tabular-nums">
									{volume.sizeGiB}
									GiB
								</span>
							{/snippet}
						</SettingsRow>
						<SettingsRow label="Last backup">
							{#snippet control()}
								{#if volume.lastBackupAt}
									<Timestamp value={volume.lastBackupAt} />
								{:else}
									<span class="text-(--text-subtle) text-sm">
										{NEVER_BACKED_UP}
									</span>
								{/if}
							{/snippet}
						</SettingsRow>
						<SettingsRow
							label={AUTOMATIC_BACKUP_LABEL}
							description={AUTOMATIC_BACKUP_DESCRIPTION}
						>
							{#snippet control(id)}
								<Switch
									{id}
									checked={volume.backupEnabled}
									disabled={!canWrite || update.isPending}
									onCheckedChange={(backupEnabled) =>
										update.mutate({ volume, body: { backupEnabled } })}
								/>
							{/snippet}
						</SettingsRow>
					</SettingsSection>
				{/each}
				<p class="text-pretty text-(--text-muted) text-sm">{RESTORE_NOTE}</p>
			</div>
		{/if}
	</DetailSection>
</PageColumn>

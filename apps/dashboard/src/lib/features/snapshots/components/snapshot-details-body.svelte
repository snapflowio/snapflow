<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snapshot } from '@snapflow/api-client';
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';

function contextLabel(index: number, count: number): string {
	return count === 1 ? 'Context' : `Context ${index + 1}`;
}

function snapshotResourcesLabel(snapshot: Snapshot): string {
	const base = `${snapshot.cpu} vCPU · ${snapshot.mem} GiB · ${snapshot.disk} GiB disk`;
	if (snapshot.gpu <= 0) return base;
	const gpuLabel = snapshot.gpuType ? gpuCardName(snapshot.gpuType) : 'GPU';
	return `${base} · ${snapshot.gpu} × ${gpuLabel}`;
}
</script>

<script lang="ts">
import ScrollText from '@lucide/svelte/icons/scroll-text';
import { formatCommandWords } from '@snapflow/schemas/common/utils/command-words.util';
import { createQuery } from '@tanstack/svelte-query';
import { snapshotBuildLogsQueryOptions } from '#lib/api/logs.ts';
import PanelSection, {
	PANEL_CODE_CLASS,
} from '#lib/components/detail/panel-section.svelte';
import { scrollRegion } from '#lib/components/detail/scroll-region.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import BuildLogViewer from '#lib/features/logs/components/build-log-viewer.svelte';
import BuildLogsSheet, {
	BUILD_LOGS_SHEET,
} from '#lib/features/logs/components/build-logs-sheet.svelte';
import {
	formatSnapshotSize,
	matchesSnapshotView,
	SnapshotView,
} from '#lib/features/snapshots/lib/snapshots-list.ts';

interface SnapshotDetailsBodyProps {
	snapshot: Snapshot;
}

let { snapshot }: SnapshotDetailsBodyProps = $props();

let logsOpen = $state(false);
const building = $derived(matchesSnapshotView(snapshot, SnapshotView.Building));
const failed = $derived(matchesSnapshotView(snapshot, SnapshotView.Failed));
const buildLogsQuery = createQuery(() => ({
	...snapshotBuildLogsQueryOptions(snapshot.id, building),
	enabled: Boolean(snapshot.buildInfo) && (logsOpen || building || failed),
}));

async function openLogs(): Promise<void> {
	logsOpen = true;
	await modals.open(
		BuildLogsSheet,
		{
			title: `Build logs of ${snapshot.name}`,
			filename: `${snapshot.name}-build.log`,
			query: buildLogsQuery,
			building: () => building,
		},
		BUILD_LOGS_SHEET
	);
	logsOpen = false;
}

const entrypoint = $derived(
	snapshot.entrypoint ? formatCommandWords(snapshot.entrypoint) : ''
);
</script>

{#snippet logsAction()}
	<Chip size="compact" leftIcon={ScrollText} onclick={() => void openLogs()}>
		Full logs
	</Chip>
{/snippet}

<div class="flex flex-col gap-3">
	{#if failed && snapshot.errorReason}
		<Notice
			tone="error"
			title={snapshot.buildInfo ? 'Build failed' : 'Snapshot failed'}
			description={snapshot.errorReason}
			class="mb-1"
		/>
	{/if}
	<KeyValueList framed={false} label="Snapshot details">
		<KeyValueRow label="Status">
			<ResourceStateBadge
				errorReason={snapshot.errorReason}
				state={snapshot.state}
			/>
		</KeyValueRow>
		<KeyValueRow
			label="Container image"
			value={snapshot.imageName ??
				(snapshot.buildInfo ? 'Declarative build' : undefined)}
			mono={Boolean(snapshot.imageName)}
			copy={snapshot.imageName}
			copyLabel="Copy image"
		/>
		<KeyValueRow
			label="Startup command"
			value={entrypoint || 'Image default'}
			mono={Boolean(entrypoint)}
			copy={entrypoint || undefined}
			copyLabel="Copy startup command"
		/>
		<KeyValueRow label="Resources" value={snapshotResourcesLabel(snapshot)} />
		<KeyValueRow
			label="Size"
			value={snapshot.size === null
				? 'Pending'
				: formatSnapshotSize(snapshot.size)}
		/>
		{#if snapshot.general}
			<KeyValueRow label="Type">
				<Badge size="pill">System</Badge>
			</KeyValueRow>
		{/if}
		<KeyValueRow label="Created">
			<Timestamp value={snapshot.createdAt} />
		</KeyValueRow>
		<KeyValueRow label="Last used">
			{#if snapshot.lastUsedAt}
				<Timestamp value={snapshot.lastUsedAt} />
			{:else}
				<span class="text-(--text-muted)">Never</span>
			{/if}
		</KeyValueRow>
	</KeyValueList>
	{#if snapshot.buildInfo && (building || failed)}
		<PanelSection title="Build output" action={logsAction}>
			<BuildLogViewer
				query={buildLogsQuery}
				{building}
				filename={`${snapshot.name}-build.log`}
				class="h-64 flex-none"
			/>
		</PanelSection>
	{/if}
	{#if snapshot.buildInfo}
		{const buildInfo = $derived(snapshot.buildInfo)}
		<PanelSection title="Build">
			<KeyValueList framed={false} label="Build">
				<KeyValueRow label="Started">
					<Timestamp value={buildInfo.createdAt} />
				</KeyValueRow>
				<KeyValueRow label="Updated">
					<Timestamp value={buildInfo.updatedAt} />
				</KeyValueRow>
				{const contextHashes = $derived(buildInfo.contextHashes ?? [])}
				{#each contextHashes as hash, index (`${hash}-${index}`)}
					{const label = $derived(contextLabel(index, contextHashes.length))}
					<KeyValueRow
						{label}
						value={hash}
						mono
						copy={hash}
						copyLabel={`Copy ${label.toLowerCase()} hash`}
					/>
				{/each}
			</KeyValueList>
			{#if buildInfo.dockerfileContent}
				<pre
					{...scrollRegion('Dockerfile')}
					class={[
						PANEL_CODE_CLASS,
						'max-h-75 outline-none focus-visible:focus-ring-inset whitespace-pre-wrap wrap-break-word',
					]}
				>{buildInfo.dockerfileContent}</pre>
			{/if}
		</PanelSection>
	{/if}
</div>

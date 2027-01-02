<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import {
	backupStatus,
	type RecoveryRow,
	recoveryRows,
} from '#lib/features/sandboxes/lib/sandbox-recovery.ts';
import {
	SandboxPage,
	sandboxHref,
} from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { getSandboxDetailActions } from '#lib/features/sandboxes/state/sandbox-detail-actions.svelte.ts';
import { goto } from '$app/navigation';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import DatabaseArrowUp from '~icons/keyline-icons/database-arrow-up-two-tone';
import GitFork from '~icons/keyline-icons/git-fork-two-tone';
import ImageArrowUp from '~icons/keyline-icons/image-arrow-up-two-tone';

const COLUMN_WIDTH = { kind: 120, size: 104 } as const;
const NAME_COLUMN_GROW = 2;

const detail = getSandboxDetail();
const actions = getSandboxDetailActions();
const recovery = $derived(actions.recovery);
const sandbox = $derived(detail.sandbox);
const backup = $derived(backupStatus(sandbox));
const rows = $derived(
	detail.forksQuery.data ? recoveryRows(detail.forksQuery.data) : []
);

const column = resourceColumnHelper<RecoveryRow>();
const columns: ResourceColumnDefs<RecoveryRow> = [
	column.display({
		id: 'name',
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.sandbox.name,
				href: row.original.deleted
					? undefined
					: sandboxHref(row.original.sandbox.id),
				tile: { icon: AppWindowTerminal },
			}),
	}),
	column.accessor('kind', {
		header: 'Kind',
		meta: { width: COLUMN_WIDTH.kind },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.display({
		id: 'created',
		header: 'Created',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.sandbox.createdAt),
	}),
	column.display({
		id: 'size',
		header: 'Size',
		meta: { width: COLUMN_WIDTH.size, align: 'end' },
		cell: ({ row }) =>
			resourceTextCell({ label: `${row.original.sandbox.disk} GiB` }),
	}),
];

const headerActions: readonly HeaderAction[] = $derived([
	{
		id: 'back-up',
		label: 'Back up',
		icon: DatabaseArrowUp,
		visible: detail.canWrite,
		pending: recovery.backupMutation.isPending,
		disabled: recovery.backupBlockedReason !== null,
		disabledReason: recovery.backupBlockedReason ?? undefined,
		onSelect: () => recovery.backupMutation.mutate(),
	},
	{
		id: 'snapshot',
		label: 'Create snapshot',
		icon: ImageArrowUp,
		visible: detail.canWrite,
		disabled: recovery.snapshotBlockedReason !== null,
		disabledReason: recovery.snapshotBlockedReason ?? undefined,
		onSelect: () => recovery.openNamedAction('snapshot'),
	},
	{
		id: 'fork',
		label: 'Fork',
		icon: GitFork,
		visible: detail.canWrite,
		disabled: recovery.forkBlockedReason !== null,
		disabledReason: recovery.forkBlockedReason ?? undefined,
		onSelect: () => recovery.openNamedAction('fork'),
	},
]);
</script>

{#snippet pageActions()}
	<HeaderActionCluster size="compact" actions={headerActions} />
{/snippet}

{#snippet emptyForks()}
	<EmptyState
		icon={GitFork}
		size="sm"
		bordered={false}
		title="No forks yet"
		description={recovery.forkBlockedReason ??
			'Fork the sandbox to get a copy of it.'}
	/>
{/snippet}

<SandboxPageFrame page={SandboxPage.Recovery} actions={pageActions}>
	<SectionCard
		title="Backup"
		description="The latest backup restores the sandbox on another machine."
		body="flush"
	>
		<SettingsRows>
			<SettingsRow label="Status">
				<StatusLabel
					shape={backup.shape}
					tone={backup.tone}
					label={backup.label}
					description={sandbox.backupErrorReason ?? undefined}
				/>
			</SettingsRow>
			<SettingsRow label="Last backup">
				{#if sandbox.backupCreatedAt}
					<Timestamp value={sandbox.backupCreatedAt} />
				{:else}
					<span class="text-(--text-subtle)">Never</span>
				{/if}
			</SettingsRow>
		</SettingsRows>
	</SectionCard>
	<ResourceDataTable
		caption="Snapshots and forks"
		{columns}
		data={rows}
		getRowId={(row) => row.sandbox.id}
		rowLabel={(row) => row.sandbox.name}
		isLoading={detail.forksQuery.isPending}
		errorMessage={detail.forksQuery.isError
			? "Couldn't load snapshots and forks"
			: undefined}
		onRetry={() => void detail.forksQuery.refetch()}
		empty={emptyForks}
		rowClickable={(row) => !row.deleted}
		onRowClick={(sandboxId) => void goto(sandboxHref(sandboxId))}
	/>
</SandboxPageFrame>

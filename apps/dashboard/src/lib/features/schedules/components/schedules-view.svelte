<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Schedule } from '@snapflow/api-client';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';

const COLUMN_WIDTH = { service: 136 } as const;
const NAME_COLUMN_GROW = 1.5;
const RUN_PENDING_REASON = 'Starting a run';

interface ScheduleStatus {
	label: string;
	variant: BadgeVariant;
}

function scheduleStatus({
	enabled,
	disabledReason,
	consecutiveFailures,
}: Schedule): ScheduleStatus {
	if (disabledReason) return { label: 'Turned off', variant: 'error' };
	if (!enabled) return { label: 'Off', variant: 'neutral' };
	return consecutiveFailures > 0
		? { label: `Failed ${consecutiveFailures}x`, variant: 'warning' }
		: { label: 'On', variant: 'success' };
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	deleteScheduleMutationOptions,
	runScheduleMutationOptions,
	serviceSchedulesQueryOptions,
} from '#lib/api/schedules.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { deleteScheduleCopy } from '#lib/features/schedules/lib/schedule-form.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { cronLabel } from '#lib/utils/cron.ts';
import { goto } from '$app/navigation';
import CalendarClock from '~icons/keyline-icons/calendar-clock-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import ScheduleModal from './schedule-modal.svelte';
import SchedulePanel from './schedule-panel.svelte';

let { detail }: { detail: ServiceDetail } = $props();

const permission = getOrganizationPermission();
const canRun = $derived(permission.can({ schedules: ['run'] }));
const query = createQuery(() => serviceSchedulesQueryOptions(detail.serviceId));
const run = createMutation(() => runScheduleMutationOptions());
const removal = createMutation(() => deleteScheduleMutationOptions());
let openId = $state<string | null>(null);
const opened = $derived(query.data?.find(({ id }) => id === openId) ?? null);
const runHref = $derived(
	detail.canReadDeployments ? detail.deploymentHref : null
);
const canWrite = $derived(
	permission.can({ schedules: ['write'], terminal: ['use'] })
);
const canDelete = $derived(permission.can({ schedules: ['delete'] }));

function openEditor(schedule: Schedule | null): void {
	void modals.open(ScheduleModal, { detail, schedule });
}

function confirmDelete(schedule: Schedule): void {
	void confirm({
		...deleteScheduleCopy(schedule.name),
		tone: ConfirmTone.Danger,
		action: async () => {
			await removal.mutateAsync(schedule);
			if (openId === schedule.id) openId = null;
		},
	});
}

const column = resourceColumnHelper<Schedule>();
const serviceColumn = column.accessor('serviceName', {
	header: 'Service',
	meta: { width: COLUMN_WIDTH.service, visibleFrom: 'md' },
	cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
});
const columns = $derived([
	column.accessor('name', {
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceTextCell({
				label: row.original.name,
				sublabel: row.original.description || row.original.command,
			}),
	}),
	...(detail.isCompose ? [serviceColumn] : []),
	column.accessor('cronExpression', {
		header: 'Schedule',
		meta: { grow: 1, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({
				label: cronLabel(row.original.cronExpression),
				sublabel: row.original.timezone,
			}),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor('nextRunAt', {
		header: 'Next run',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue(), 'Off'),
	}),
]);

function rowActions(schedule: Schedule): ResourceRowAction[] {
	return [
		{
			icon: Play,
			label: 'Run now',
			visible: canRun,
			disabled: run.isPending,
			disabledReason: RUN_PENDING_REASON,
			onSelect: () =>
				run.mutate(schedule, {
					onSuccess: ({ id }) => {
						if (runHref) void goto(runHref(id));
					},
				}),
		},
	];
}
</script>

{#snippet statusCell(schedule: Schedule)}
	{const status = $derived(scheduleStatus(schedule))}
	<Badge size="sm" variant={status.variant}>{status.label}</Badge>
{/snippet}

<ServiceRecordsView
	page={ServicePage.Schedules}
	{query}
	{columns}
	{canWrite}
	{canDelete}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={confirmDelete}
	recordLabel={({ name }) => name}
	addLabel="Add schedule"
	icon={CalendarClock}
	emptyTitle="No schedules configured"
	emptyDescription="Run a command in the container every hour, every night or whenever you need it."
	errorMessage="Couldn't load schedules"
	{rowActions}
	{openId}
	onOpen={(id) => {
		openId = id;
	}}
/>

{#if opened}
	{const schedule = $derived(opened)}
	{#key schedule.id}
		<SchedulePanel
			{schedule}
			{runHref}
			onClose={() => {
				openId = null;
			}}
		/>
	{/key}
{/if}

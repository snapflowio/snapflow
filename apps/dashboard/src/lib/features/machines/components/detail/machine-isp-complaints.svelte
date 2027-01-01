<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { IspComplaint } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import StatusBadge from '#lib/components/ui/status/status-badge.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import {
	ispDestinationLabel,
	ispOutcomeCopy,
	ispOutcomeStatus,
	ispProtocolLabel,
	ispWindowLabel,
} from '#lib/features/machines/lib/detail/isp-complaint.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import { MachineIspComplaints } from '#lib/features/machines/state/machine-isp-complaints.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { pluralize, sentenceCase } from '#lib/utils/text.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import ShieldAlert from '~icons/keyline-icons/shield-alert-two-tone';

const WRITE_REQUIRED = 'Ask a member who manages machines';
const PANEL_PARAM = 'id';

const detail = getMachineDetail();
const complaints = new MachineIspComplaints(detail);
const panel = new OpenRowParam(
	() => complaints.complaints,
	(complaint) => complaint.id,
	{ param: PANEL_PARAM }
);

const pageActions: readonly HeaderAction[] = $derived([
	{
		id: 'forward-complaint',
		label: 'Forward complaint',
		icon: Plus,
		onSelect: complaints.open,
		disabled: !complaints.canForward,
		disabledReason: WRITE_REQUIRED,
	},
]);

const COLUMN_PX = { protocol: 104, outcome: 200 } as const;
const column = resourceColumnHelper<IspComplaint>();
const columns: ResourceColumnDefs<IspComplaint> = [
	column.accessor((complaint) => ispDestinationLabel(complaint.ispComplaint), {
		id: 'destination',
		header: 'Destination',
		meta: { grow: 1 },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('createdAt', {
		id: 'received',
		header: 'Received',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.createdAt),
	}),
	column.accessor((complaint) => ispProtocolLabel(complaint.ispComplaint), {
		id: 'protocol',
		header: 'Protocol',
		meta: { width: COLUMN_PX.protocol },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.display({
		id: 'outcome',
		header: 'Outcome',
		meta: { width: COLUMN_PX.outcome },
		cell: ({ row }) => renderSnippet(outcomeCell, row.original),
	}),
];
</script>

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={panel.row !== null}
		title="ISP complaint"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row}
			{const complaint = $derived(panel.row)}
			<div class="flex flex-col gap-4 pt-2">
				<p class="text-(--text-body) text-sm">
					{ispOutcomeCopy(complaint).description}
				</p>
				<KeyValueList framed={false}>
					<KeyValueRow label="Outcome">
						<StatusLabel {...ispOutcomeStatus(complaint)} />
					</KeyValueRow>
					<KeyValueRow label="Status" value={sentenceCase(complaint.status)} />
					<KeyValueRow
						label="Destination"
						mono
						value={ispDestinationLabel(complaint.ispComplaint)}
					/>
					<KeyValueRow
						label="Source"
						mono
						value={complaint.ispComplaint?.sourceAddress ?? null}
					/>
					<KeyValueRow
						label="Protocol"
						value={ispProtocolLabel(complaint.ispComplaint)}
					/>
					<KeyValueRow
						label="Traffic"
						value={ispWindowLabel(complaint.ispComplaint)}
					/>
				</KeyValueList>
				<Chip
					variant="secondary"
					size="compact"
					class="self-start"
					leftIcon={Download}
					loading={complaints.statement.isPending}
					onclick={() => complaints.download(complaint)}
				>
					Download statement
				</Chip>
			</div>
		{/if}
	</ResourceDetailsPanel>
{/snippet}

{#snippet outcomeCell(complaint: IspComplaint)}
	{const status = $derived(ispOutcomeStatus(complaint))}
	<StatusBadge
		label={status.label}
		tone={status.tone}
		description={status.description}
	/>
{/snippet}

{#snippet empty()}
	<ResourceListEmpty
		icon={ShieldAlert}
		message="No ISP complaints yet"
		description="Abuse reports your ISP sends you can be forwarded here for review."
		create={{
			label: 'Forward complaint',
			onSelect: complaints.open,
			disabled: !complaints.canForward,
			disabledReason: WRITE_REQUIRED,
		}}
	/>
{/snippet}

<MachinePageFrame page={MachinePage.Complaints} actions={pageActions}>
	<ResourceDataTable
		caption="ISP complaints"
		{columns}
		data={complaints.complaints}
		getRowId={(complaint) => complaint.id}
		rowLabel={(complaint) => ispDestinationLabel(complaint.ispComplaint)}
		isLoading={complaints.query.isLoading}
		isFetching={complaints.query.isFetching}
		errorMessage={complaints.query.isError
			? "Couldn't load ISP complaints"
			: undefined}
		onRetry={() => void complaints.query.refetch()}
		{empty}
		selectedRowId={panel.openId}
		onRowClick={panel.open}
		footer={pluralize(complaints.complaints.length, 'complaint')}
	/>
</MachinePageFrame>
{@render detailsPanel()}

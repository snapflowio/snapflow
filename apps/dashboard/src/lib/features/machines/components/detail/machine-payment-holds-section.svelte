<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { MachinePaymentHold } from '@snapflow/api-client';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const WORKLOAD_ID_PREFIX_LENGTH = 8;
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import PageSection from '#lib/components/detail/page-section.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import StatusBadge from '#lib/components/ui/status/status-badge.svelte';
import { PAYMENT_HOLD_REASON_LABELS } from '#lib/features/machines/lib/detail/machine-health.ts';

interface MachinePaymentHoldsSectionProps {
	holds: readonly MachinePaymentHold[];
}

let { holds }: MachinePaymentHoldsSectionProps = $props();

const column = resourceColumnHelper<MachinePaymentHold>();
const columns: ResourceColumnDefs<MachinePaymentHold> = [
	column.display({
		id: 'workload',
		header: 'Workload',
		meta: { grow: 1 },
		cell: ({ row }) => renderSnippet(workloadCell, row.original),
	}),
	column.display({
		id: 'reason',
		header: 'Reason',
		meta: { grow: 2 },
		cell: ({ row }) => renderSnippet(reasonCell, row.original),
	}),
	column.display({
		id: 'held',
		header: 'Held',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.heldAt),
	}),
];
</script>

{#snippet workloadCell(hold: MachinePaymentHold)}
	<span class="truncate font-mono text-xs">
		{hold.workloadId.slice(0, WORKLOAD_ID_PREFIX_LENGTH)}
	</span>
{/snippet}

{#snippet reasonCell(hold: MachinePaymentHold)}
	<StatusBadge
		label={PAYMENT_HOLD_REASON_LABELS[hold.reason]}
		tone="warning"
		description={hold.detail}
	/>
{/snippet}

<PageSection
	title="Payment holds"
	info="Paused workloads. They resume on their own once the reason below is resolved."
>
	<ResourceDataTable
		caption="Payment holds"
		{columns}
		data={holds}
		getRowId={(hold) => hold.workloadId}
	/>
</PageSection>

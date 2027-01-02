<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Exposure } from '@snapflow/api-client';
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_WIDTH = { protocol: 96, access: 112 } as const;
const COLUMN_GROW = { port: 1, address: 2 } as const;
const PROTECTED_LABEL = 'Protected';
const PUBLIC_LABEL = 'Public';
</script>

<script lang="ts">
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { renderComponent } from '@tanstack/svelte-table';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { copyableCell } from '#lib/components/resource/table/rich-cells.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import {
	DEFAULT_PREVIEW_PORT,
	isPortProtected,
	PORT_PROTOCOL_LABEL,
	portAddress,
	previewSchema,
} from '#lib/features/sandboxes/lib/sandbox-ports.ts';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { SandboxPorts } from '#lib/features/sandboxes/state/sandbox-ports.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import EthernetPort from '~icons/keyline-icons/ethernet-port-two-tone';
import SquareArrowUpRight from '~icons/keyline-icons/square-arrow-up-right-two-tone';
import SandboxPortStateBadge from './sandbox-port-state-badge.svelte';

const ports = new SandboxPorts();

const column = resourceColumnHelper<Exposure>();
const columns: ResourceColumnDefs<Exposure> = [
	column.accessor('targetPort', {
		header: 'Port',
		meta: { grow: COLUMN_GROW.port },
		cell: ({ row }) =>
			resourceNameCell({
				name: String(row.original.targetPort),
				secondary: row.original.name,
				tile: { icon: EthernetPort },
			}),
	}),
	column.accessor('protocol', {
		header: 'Protocol',
		meta: { width: COLUMN_WIDTH.protocol, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({ label: PORT_PROTOCOL_LABEL[row.original.protocol] }),
	}),
	column.accessor(portAddress, {
		id: 'address',
		header: 'Address',
		meta: { grow: COLUMN_GROW.address, visibleFrom: 'lg' },
		cell: ({ getValue }) => copyableCell(getValue(), 'Copy address'),
	}),
	column.accessor('visibility', {
		header: 'Access',
		meta: { width: COLUMN_WIDTH.access, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({
				label: isPortProtected(row.original) ? PROTECTED_LABEL : PUBLIC_LABEL,
			}),
	}),
	column.accessor('observedState', {
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) =>
			renderComponent(SandboxPortStateBadge, {
				exposure: row.original,
				running: ports.running,
			}),
	}),
];

const previewForm = createAppForm(() => ({
	defaultValues: { port: DEFAULT_PREVIEW_PORT },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: previewSchema },
	onSubmit: ({ value }) => ports.openPreview(Number(value.port)),
}));
</script>

<SandboxPageFrame page={SandboxPage.Ports}>
	<SectionCard>
		<form
			data-settings-row=""
			class="flex items-end gap-2"
			novalidate
			onsubmit={formSubmitHandler(previewForm)}
		>
			<previewForm.AppField name="port">
				{#snippet children(field)}
					<field.TextField
						class="flex-1"
						label="Port"
						type="number"
						min={NETWORKING_INPUT_LIMITS.minimumPort}
						max={NETWORKING_INPUT_LIMITS.maximumPort}
					/>
				{/snippet}
			</previewForm.AppField>
			<previewForm.Subscribe
				selector={(state) => [state.canSubmit, state.isSubmitting] as const}
			>
				{#snippet children([canSubmit, isSubmitting])}
					<Chip
						type="submit"
						leftIcon={SquareArrowUpRight}
						loading={isSubmitting}
						disabled={!canSubmit ||
							isSubmitting ||
							ports.openBlockedReason !== null}
						disabledReason={ports.openBlockedReason ?? undefined}
					>
						Open preview
					</Chip>
				{/snippet}
			</previewForm.Subscribe>
		</form>
	</SectionCard>
	<ResourceRecordTable
		resource="ports"
		query={ports.query}
		{columns}
		records={ports.ports}
		recordName={({ targetPort }) => `port ${targetPort}`}
		rowActions={ports.rowActions}
		footer={pluralize(ports.ports.length, 'port')}
		empty={{
			icon: EthernetPort,
			message: 'No open ports',
			description: 'Open a preview, or open a port with the SDK or the API.',
		}}
	/>
</SandboxPageFrame>

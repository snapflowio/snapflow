<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServicePort } from '@snapflow/api-client';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const COLUMN_WIDTH = { protocol: 128, origin: 144 } as const;

function portLabel(port: ServicePort): string {
	return `port ${port.publishedPort}`;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	deleteServicePortMutationOptions,
	servicePortsQueryOptions,
} from '#lib/api/services/networking.ts';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { deleteRecordCopy } from '#lib/features/services/lib/forms/advanced-forms.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import Cable from '~icons/keyline-icons/cable-two-tone';
import ServicePortModal from './service-port-modal.svelte';

let { detail }: { detail: ServiceDetail } = $props();

const query = createQuery(() => servicePortsQueryOptions(detail.serviceId));
const removal = createMutation(() => deleteServicePortMutationOptions());

function openEditor(record: ServicePort | null): void {
	void modals.open(ServicePortModal, { detail, port: record });
}

function confirmDelete(port: ServicePort): void {
	void confirm({
		...deleteRecordCopy(
			'port',
			portLabel(port),
			port.declared
				? 'Connections to it stop working. The next deploy adds it again, unless you also remove it from the Compose file.'
				: 'Connections to it stop working.'
		),
		tone: ConfirmTone.Danger,
		action: () => removal.mutateAsync(port),
	});
}

const column = resourceColumnHelper<ServicePort>();
const serviceColumn = column.accessor('serviceName', {
	header: 'Service',
	meta: { grow: 1, visibleFrom: 'md' },
	cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
});
const originColumn = column.accessor('declared', {
	header: 'Added by',
	meta: { width: COLUMN_WIDTH.origin, visibleFrom: 'md' },
	cell: ({ row }) => renderSnippet(originCell, row.original),
});
const columns = $derived([
	column.accessor('publishedPort', {
		header: 'Published port',
		meta: { grow: 1 },
		cell: ({ getValue }) => resourceTextCell({ label: String(getValue()) }),
	}),
	column.accessor('targetPort', {
		header: 'Target port',
		meta: { grow: 1 },
		cell: ({ getValue }) => resourceTextCell({ label: String(getValue()) }),
	}),
	column.accessor('protocol', {
		header: 'Protocol',
		meta: { width: COLUMN_WIDTH.protocol },
		cell: ({ row }) => renderSnippet(protocolCell, row.original),
	}),
	...(detail.isCompose ? [serviceColumn, originColumn] : []),
]);
</script>

{#snippet originCell(port: ServicePort)}
	<Badge size="sm">{port.declared ? 'Compose file' : 'You'}</Badge>
{/snippet}

{#snippet protocolCell(port: ServicePort)}
	<Badge size="sm" class="uppercase">{port.protocol}</Badge>
{/snippet}

<ServiceRecordsView
	page={ServicePage.Ports}
	{query}
	{columns}
	canWrite={detail.canWrite}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={confirmDelete}
	recordLabel={portLabel}
	addLabel="Add port"
	icon={Cable}
	emptyTitle="No ports configured"
	emptyDescription="Web traffic uses domains. Add a port for anything else, such as a game server or a database."
	errorMessage="Couldn't load ports"
/>

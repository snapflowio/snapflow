<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ServiceKind, type ServiceMount } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import { BADGE_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

interface ServiceMountsSectionProps {
	detail: ServiceDetail;
	children?: Snippet;
}

const FILES_KEPT = 'Its files stay on the data volume.';
const VOLUME_MOUNT_DELETED: Readonly<Record<ServiceKind, string>> = {
	[ServiceKind.Application]: FILES_KEPT,
	[ServiceKind.Compose]: FILES_KEPT,
	[ServiceKind.Database]: `${FILES_KEPT} The database can't deploy while its data directory has no volume.`,
};

function mountSource(mount: ServiceMount): string {
	return mount.volumeName ?? mount.filePath ?? '';
}
</script>

<script lang="ts">
import { ServiceMountType } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	deleteServiceMountMutationOptions,
	serviceMountsQueryOptions,
} from '#lib/api/services/mounts.ts';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import {
	deleteRecordCopy,
	MOUNT_TYPE_LABEL,
} from '#lib/features/services/lib/forms/advanced-forms.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import HardDrive from '~icons/keyline-icons/hard-drive-two-tone';
import ServiceMountModal from './service-mount-modal.svelte';

let { detail, children }: ServiceMountsSectionProps = $props();

const query = createQuery(() => serviceMountsQueryOptions(detail.serviceId));
const removal = createMutation(() => deleteServiceMountMutationOptions());

function openEditor(record: ServiceMount | null): void {
	void modals.open(
		ServiceMountModal,
		{ detail, mount: record },
		{ size: ModalSize.Lg }
	);
}

function confirmDelete(mount: ServiceMount): void {
	void confirm({
		...deleteRecordCopy(
			'mount',
			mountSource(mount),
			mount.type === ServiceMountType.Volume
				? VOLUME_MOUNT_DELETED[detail.service.kind]
				: 'The file content is deleted.'
		),
		tone: ConfirmTone.Danger,
		action: () => removal.mutateAsync(mount),
	});
}

const column = resourceColumnHelper<ServiceMount>();
const serviceColumn = column.accessor('serviceName', {
	header: 'Service',
	meta: { grow: 1, visibleFrom: 'md' },
	cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
});
const columns = $derived([
	column.display({
		id: 'source',
		header: 'Source',
		meta: { grow: 1 },
		cell: ({ row }) => resourceTextCell({ label: mountSource(row.original) }),
	}),
	column.accessor('mountPath', {
		header: 'Mount path',
		meta: { grow: 1 },
		cell: ({ getValue }) => renderSnippet(pathCell, getValue()),
	}),
	...(detail.isCompose ? [serviceColumn] : []),
	column.accessor('type', {
		header: 'Type',
		meta: BADGE_COLUMN,
		cell: ({ row }) => renderSnippet(typeCell, row.original),
	}),
]);
</script>

{#snippet typeCell(mount: ServiceMount)}
	<Badge size="sm">{MOUNT_TYPE_LABEL[mount.type]}</Badge>
{/snippet}

{#snippet pathCell(path: string)}
	<span class="block min-w-0 truncate font-mono text-xs" title={path}>
		{path}
	</span>
{/snippet}

<ServiceRecordsView
	page={ServicePage.Storage}
	{query}
	{columns}
	canWrite={detail.canWrite}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={confirmDelete}
	recordLabel={mountSource}
	addLabel="Add volume"
	icon={HardDrive}
	emptyTitle="No volumes or mounts configured"
	emptyDescription={detail.isCompose
		? 'The volumes in your Compose file work without adding them here.'
		: 'Files the service writes are lost on every deploy.'}
	errorMessage="Couldn't load the mounts"
	{children}
/>

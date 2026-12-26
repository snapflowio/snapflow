<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceBasicAuth } from '@snapflow/api-client';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
</script>

<script lang="ts">
import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	deleteServiceBasicAuthMutationOptions,
	serviceBasicAuthQueryOptions,
} from '#lib/api/services/networking.ts';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { deleteRecordCopy } from '#lib/features/services/lib/forms/advanced-forms.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import ServiceBasicAuthModal from './service-basic-auth-modal.svelte';

let { detail }: { detail: ServiceDetail } = $props();

const query = createQuery(() => serviceBasicAuthQueryOptions(detail.serviceId));
const removal = createMutation(() => deleteServiceBasicAuthMutationOptions());

function openEditor(record: ServiceBasicAuth | null): void {
	void modals.open(ServiceBasicAuthModal, {
		serviceId: detail.serviceId,
		credential: record,
	});
}

function confirmDelete(credential: ServiceBasicAuth): void {
	void confirm({
		...deleteRecordCopy(
			'user',
			credential.username,
			'They can no longer sign in.'
		),
		tone: ConfirmTone.Danger,
		action: () => removal.mutateAsync(credential),
	});
}

const column = resourceColumnHelper<ServiceBasicAuth>();
const columns = [
	column.accessor('username', {
		header: 'Username',
		meta: { grow: 1 },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('updatedAt', {
		header: 'Updated',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
</script>

<ServiceRecordsView
	page={ServicePage.BasicAuth}
	{query}
	{columns}
	canWrite={detail.canWrite}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={confirmDelete}
	recordLabel={(credential) => credential.username}
	addLabel="Add user"
	icon={LockKeyhole}
	emptyTitle="No users yet"
	emptyDescription="Anyone with the URL can open the service."
	errorMessage="Couldn't load the basic auth users"
/>

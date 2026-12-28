<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceRedirect } from '@snapflow/api-client';
import { BADGE_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
</script>

<script lang="ts">
import CornerUpRight from '@lucide/svelte/icons/corner-up-right';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	deleteServiceRedirectMutationOptions,
	serviceRedirectsQueryOptions,
} from '#lib/api/services/networking.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { deleteRecordCopy } from '#lib/features/services/lib/forms/advanced-forms.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import ServiceRedirectModal from './service-redirect-modal.svelte';

let { detail }: { detail: ServiceDetail } = $props();

const query = createQuery(() => serviceRedirectsQueryOptions(detail.serviceId));
const removal = createMutation(() => deleteServiceRedirectMutationOptions());

function openEditor(record: ServiceRedirect | null): void {
	void modals.open(ServiceRedirectModal, {
		serviceId: detail.serviceId,
		redirect: record,
	});
}

function confirmDelete(redirect: ServiceRedirect): void {
	void confirm({
		...deleteRecordCopy(
			'redirect',
			redirect.regex,
			'Matching requests reach the service again.'
		),
		tone: ConfirmTone.Danger,
		action: () => removal.mutateAsync(redirect),
	});
}

const column = resourceColumnHelper<ServiceRedirect>();
const columns = [
	column.accessor('regex', {
		header: 'Regex',
		meta: { grow: 1 },
		cell: ({ getValue }) => renderSnippet(patternCell, getValue()),
	}),
	column.accessor('replacement', {
		header: 'Replacement',
		meta: { grow: 1 },
		cell: ({ getValue }) => renderSnippet(patternCell, getValue()),
	}),
	column.accessor('permanent', {
		header: 'Type',
		meta: BADGE_COLUMN,
		cell: ({ row }) => renderSnippet(typeCell, row.original),
	}),
];
</script>

{#snippet patternCell(pattern: string)}
	<span class="block min-w-0 truncate font-mono text-xs" title={pattern}>
		{pattern}
	</span>
{/snippet}

{#snippet typeCell(redirect: ServiceRedirect)}
	<Badge size="sm">{redirect.permanent ? 'Permanent' : 'Temporary'}</Badge>
{/snippet}

<ServiceRecordsView
	page={ServicePage.Redirects}
	{query}
	{columns}
	canWrite={detail.canWrite}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={confirmDelete}
	recordLabel={(redirect) => redirect.regex}
	addLabel="Add redirect"
	icon={CornerUpRight}
	emptyTitle="No redirects configured"
	emptyDescription="Redirect www to non-www, or send matching URLs somewhere else."
	errorMessage="Couldn't load redirects"
/>

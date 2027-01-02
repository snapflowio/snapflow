<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Secret } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourcePaginationConfig } from '#lib/components/resource/resource-pagination.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const NAME_COLUMN_GROW = 3;
const COLUMN_WIDTH = { version: 104 } as const;

interface SecretsTableProps {
	secrets: readonly Secret[];
	isLoading: boolean;
	isError: boolean;
	openSecretId: string | null;
	onRetry: () => void;
	onOpen: (secretId: string) => void;
	rowActions: (secret: Secret) => readonly ResourceRowAction[];
	sortConfig: ResourceSortConfig;
	pagination: ResourcePaginationConfig;
	footer: string;
	empty: Snippet;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Key from '~icons/keyline-icons/key-two-tone';

let {
	secrets,
	isLoading,
	isError,
	openSecretId,
	onRetry,
	onOpen,
	rowActions,
	sortConfig,
	pagination,
	footer,
	empty,
}: SecretsTableProps = $props();

const column = resourceColumnHelper<Secret>();
const columns: ResourceColumnDefs<Secret> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: Key },
				secondary: row.original.description,
			}),
	}),
	column.accessor('currentVersion', {
		id: 'version',
		header: 'Version',
		meta: { width: COLUMN_WIDTH.version },
		cell: ({ getValue }) => resourceTextCell({ label: `v${getValue()}` }),
	}),
	column.accessor('updatedAt', {
		id: 'updated',
		header: 'Updated',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet actionsCell(secret: Secret)}
	<ResourceRowActions
		label={`Actions for ${secret.name}`}
		actions={rowActions(secret)}
	/>
{/snippet}

<ResourceDataTable
	caption="Secrets"
	{columns}
	data={secrets}
	getRowId={(secret) => secret.id}
	rowLabel={(secret) => secret.name}
	{sortConfig}
	sortedByServer
	{pagination}
	{footer}
	{isLoading}
	errorMessage={isError ? "Couldn't load secrets" : undefined}
	{onRetry}
	{empty}
	selectedRowId={openSecretId}
	onRowClick={onOpen}
	rowContextMenu
/>

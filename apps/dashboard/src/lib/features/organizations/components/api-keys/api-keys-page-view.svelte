<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ApiKeyListItem } from '#lib/api/organizations/api-keys.ts';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_GROW = { name: 3, projects: 2 } as const;
const NEVER_USED_LABEL = 'Never used';
const NO_EXPIRY_LABEL = 'Never';
const ALL_PROJECTS_LABEL = 'All projects';

function apiKeyName({ name, id }: ApiKeyListItem): string {
	return name ?? id;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import {
	API_KEY_STATUS_DISPLAY,
	apiKeyInactive,
	apiKeyPrefix,
	apiKeyStatus,
} from '#lib/features/organizations/lib/api-key-display.ts';
import { ApiKeysPage } from '#lib/features/organizations/state/api-keys-page.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import KeyRound from '~icons/keyline-icons/key-round-two-tone';

const page = new ApiKeysPage();

const column = resourceColumnHelper<ApiKeyListItem>();
const columns: ResourceColumnDefs<ApiKeyListItem> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) =>
			resourceNameCell({
				name: apiKeyName(row.original),
				tile: { icon: KeyRound },
				secondary: apiKeyPrefix(row.original),
			}),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'projects',
		header: 'Projects',
		meta: { grow: COLUMN_GROW.projects, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({
				label: page.projectLimit(row.original) ?? ALL_PROJECTS_LABEL,
			}),
	}),
	column.accessor('lastRequest', {
		header: 'Last used',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue(), NEVER_USED_LABEL),
	}),
	column.accessor('expiresAt', {
		header: 'Expires',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue(), NO_EXPIRY_LABEL),
	}),
];
</script>

{#snippet statusCell(apiKey: ApiKeyListItem)}
	{const display = $derived(API_KEY_STATUS_DISPLAY[apiKeyStatus(apiKey)])}
	<Badge size="sm" variant={display.badge}>{display.label}</Badge>
{/snippet}

<ResourceListPage
	title="API keys"
	search={page.allKeys.length > 0
		? {
				value: page.search.value,
				onChange: (value) => (page.search.value = value),
				placeholder: 'Search API keys',
			}
		: undefined}
	create={page.create}
>
	<ResourceRecordTable
		resource="API keys"
		query={page.apiKeysQuery}
		{columns}
		records={page.apiKeys}
		recordName={apiKeyName}
		rowActions={page.rowActions}
		rowDimmed={(apiKey) => apiKeyInactive(apiKeyStatus(apiKey))}
		footer={pluralize(page.apiKeys.length, 'key')}
		empty={{
			icon: KeyRound,
			message: 'No API keys yet',
			description: 'Create a key to call the Snapflow API, SDK or CLI.',
		}}
		create={page.create}
		search={page.allKeys.length > 0 ? page.search.value : undefined}
		onClearSearch={() => (page.search.value = '')}
	/>
</ResourceListPage>

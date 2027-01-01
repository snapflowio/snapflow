<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TagListItem } from '@snapflow/api-client';

const COLUMN_GROW = { name: 3, usage: 2 } as const;
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import { TagsSettings } from '#lib/features/tags/state/tags-settings.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import TagIcon from '~icons/keyline-icons/tag-two-tone';

const settings = new TagsSettings();

const column = resourceColumnHelper<TagListItem>();
const columns: ResourceColumnDefs<TagListItem> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) => renderSnippet(nameCell, row.original),
	}),
	column.display({
		id: 'usage',
		header: 'Used by',
		meta: { grow: COLUMN_GROW.usage },
		cell: ({ row }) =>
			resourceTextCell({
				label: pluralize(row.original.projectCount, 'project'),
				sublabel: pluralize(row.original.serviceCount, 'service'),
			}),
	}),
];
</script>

{#snippet nameCell({ name, color }: TagListItem)}
	<span class="flex min-w-0 items-center gap-3">
		<span
			aria-hidden="true"
			class={[
				'size-8 shrink-0 rounded-lg shadow-button',
				!color && 'bg-(--control)',
			]}
			style:background-color={color}
		></span>
		<OverflowText text={name} class="font-medium text-(--text-primary)" />
	</span>
{/snippet}

<ResourceListPage
	title="Tags"
	info="Create and manage tags to organize your projects and services"
	search={settings.allTags.length > 0
		? {
				value: settings.search.value,
				onChange: (value) => (settings.search.value = value),
				placeholder: 'Search tags',
			}
		: undefined}
	create={settings.create}
>
	<ResourceRecordTable
		resource="tags"
		query={settings.tagsQuery}
		{columns}
		records={settings.tags}
		recordName={({ name }) => name}
		rowActions={settings.rowActions}
		footer={pluralize(settings.tags.length, 'tag')}
		empty={{
			icon: TagIcon,
			message: 'No tags yet',
			description:
				'Create your first tag to start organizing projects and services.',
		}}
		create={settings.canWrite ? settings.create : undefined}
		search={settings.allTags.length > 0 ? settings.search.value : undefined}
		onClearSearch={() => (settings.search.value = '')}
	/>
</ResourceListPage>

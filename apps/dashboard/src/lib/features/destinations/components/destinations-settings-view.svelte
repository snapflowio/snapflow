<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Destination } from '@snapflow/api-client';

const COLUMN_GROW = { name: 3, bucket: 2, endpoint: 2 } as const;
</script>

<script lang="ts">
import HardDriveUpload from '@lucide/svelte/icons/hard-drive-upload';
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
import Badge from '#lib/components/ui/badge.svelte';
import { DestinationsSettings } from '#lib/features/destinations/state/destinations-settings.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

const settings = new DestinationsSettings();

const column = resourceColumnHelper<Destination>();
const columns: ResourceColumnDefs<Destination> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: HardDriveUpload },
				badge: row.original.encryptionEnabled ? encryptedBadge : undefined,
			}),
	}),
	column.accessor('bucket', {
		header: 'Bucket',
		meta: { grow: COLUMN_GROW.bucket },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('endpoint', {
		header: 'Endpoint',
		meta: { grow: COLUMN_GROW.endpoint, visibleFrom: 'md' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: new URL(getValue()).host }),
	}),
];
</script>

{#snippet encryptedBadge()}
	<Badge size="sm">Encrypted</Badge>
{/snippet}

<ResourceListPage
	title="Destinations"
	info="The S3 buckets your database and volume backups are uploaded to."
	create={settings.create}
>
	<ResourceRecordTable
		resource="destinations"
		query={settings.query}
		{columns}
		records={settings.destinations}
		recordName={({ name }) => name}
		rowActions={settings.rowActions}
		footer={pluralize(settings.destinations.length, 'destination')}
		empty={{
			icon: HardDriveUpload,
			message: 'No destinations yet',
			description: 'Add a bucket to back up databases and volumes.',
		}}
		create={settings.create}
	/>
</ResourceListPage>

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ContainerRegistry } from '@snapflow/api-client';

const COLUMN_GROW = {
	name: 3,
	host: 2,
	username: 2,
	imagePrefix: 2,
} as const;
</script>

<script lang="ts">
import HexSimple from '#lib/components/icons/hex-simple.svelte';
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
import { RegistriesSettings } from '#lib/features/registries/state/registries-settings.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

const settings = new RegistriesSettings();

const column = resourceColumnHelper<ContainerRegistry>();
const columns: ResourceColumnDefs<ContainerRegistry> = [
	column.accessor('registryName', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ getValue }) =>
			resourceNameCell({ name: getValue(), tile: { icon: HexSimple } }),
	}),
	column.accessor('registryUrl', {
		header: 'Host',
		meta: { grow: COLUMN_GROW.host },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('username', {
		header: 'Username',
		meta: { grow: COLUMN_GROW.username, visibleFrom: 'md' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('imagePrefix', {
		header: 'Image prefix',
		meta: { grow: COLUMN_GROW.imagePrefix, visibleFrom: 'lg' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
];
</script>

<ResourceListPage
	title="Registries"
	info="Save the logins of your private registries. Services and snapshots use them when an image comes from the same host."
	create={settings.create}
>
	<ResourceRecordTable
		resource="registries"
		query={settings.query}
		{columns}
		records={settings.registries}
		recordName={({ registryName }) => registryName}
		rowActions={settings.rowActions}
		footer={pluralize(settings.registries.length, 'registry', 'registries')}
		empty={{
			icon: HexSimple,
			message: 'No registries yet',
			description: 'Add a registry to pull private images.',
		}}
		create={settings.create}
	/>
</ResourceListPage>

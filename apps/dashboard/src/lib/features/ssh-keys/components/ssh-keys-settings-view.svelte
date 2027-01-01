<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SshKey } from '@snapflow/api-client';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_GROW = { name: 2, fingerprint: 3 } as const;
const COLUMN_WIDTH = { type: 120 } as const;
const NEVER_USED_LABEL = 'Never used';
</script>

<script lang="ts">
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
import {
	copyableCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import { SSH_KEY_TYPE_LABEL } from '#lib/features/ssh-keys/lib/ssh-key-form.ts';
import { SshKeysSettings } from '#lib/features/ssh-keys/state/ssh-keys-settings.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import KeySquare from '~icons/keyline-icons/key-square-two-tone';
import KnownHostsSection from './known-hosts-section.svelte';

const settings = new SshKeysSettings();

const column = resourceColumnHelper<SshKey>();
const columns: ResourceColumnDefs<SshKey> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: KeySquare },
				secondary: row.original.description,
			}),
	}),
	column.accessor('type', {
		header: 'Type',
		meta: { width: COLUMN_WIDTH.type },
		cell: ({ row }) =>
			resourceTextCell({ label: SSH_KEY_TYPE_LABEL[row.original.type] }),
	}),
	column.accessor('fingerprint', {
		header: 'Fingerprint',
		meta: { grow: COLUMN_GROW.fingerprint, visibleFrom: 'lg' },
		cell: ({ getValue, row }) =>
			copyableCell(getValue(), `Copy fingerprint of ${row.original.name}`),
	}),
	column.accessor('lastUsedAt', {
		header: 'Last used',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue(), NEVER_USED_LABEL),
	}),
];
</script>

<ResourceListPage
	title="SSH keys"
	info="Keys Snapflow clones git repositories with over SSH."
	create={settings.create}
>
	<div class="grid shrink-0 grid-cols-1 gap-8">
		<ResourceRecordTable
			resource="SSH keys"
			query={settings.query}
			{columns}
			records={settings.sshKeys}
			recordName={({ name }) => name}
			rowActions={settings.rowActions}
			footer={pluralize(settings.sshKeys.length, 'key')}
			empty={{
				icon: KeySquare,
				message: 'No SSH keys yet',
				description:
					'Add a key to deploy a private repository by its SSH address.',
			}}
			create={settings.create}
		/>
		<KnownHostsSection />
	</div>
</ResourceListPage>

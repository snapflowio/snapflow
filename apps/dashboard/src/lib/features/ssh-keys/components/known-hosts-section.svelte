<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SshKnownHost } from '@snapflow/api-client';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_GROW = { host: 2, fingerprint: 3 } as const;
const COLUMN_WIDTH = { port: 80, algorithm: 160 } as const;
</script>

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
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
import { KnownHosts } from '#lib/features/ssh-keys/state/known-hosts.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';

const knownHosts = new KnownHosts();

const column = resourceColumnHelper<SshKnownHost>();
const columns: ResourceColumnDefs<SshKnownHost> = [
	column.accessor('host', {
		header: 'Host',
		meta: { grow: COLUMN_GROW.host },
		cell: ({ getValue }) =>
			resourceNameCell({ name: getValue(), tile: { icon: GitBranch } }),
	}),
	column.accessor('port', {
		header: 'Port',
		meta: { width: COLUMN_WIDTH.port },
		cell: ({ getValue }) => resourceTextCell({ label: String(getValue()) }),
	}),
	column.accessor('algorithm', {
		header: 'Type',
		meta: { width: COLUMN_WIDTH.algorithm, visibleFrom: 'xl' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('fingerprint', {
		header: 'Fingerprint',
		meta: { grow: COLUMN_GROW.fingerprint, visibleFrom: 'lg' },
		cell: ({ getValue, row }) =>
			copyableCell(getValue(), `Copy fingerprint of ${row.original.host}`),
	}),
	column.accessor('createdAt', {
		header: 'First seen',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
</script>

<PageSection
	title="Known hosts"
	description="Snapflow saves the host key of your git server on the first connection and refuses a different key. Delete the host after your server got a new key."
>
	<ResourceRecordTable
		resource="known hosts"
		query={knownHosts.query}
		{columns}
		records={knownHosts.records}
		recordName={({ host }) => host}
		rowActions={knownHosts.rowActions}
		footer={pluralize(knownHosts.records.length, 'host')}
		empty={{
			icon: GitBranch,
			message: 'No known hosts yet',
			description:
				'GitHub, GitLab.com and Bitbucket are checked against their published keys and are not listed.',
		}}
	/>
</PageSection>

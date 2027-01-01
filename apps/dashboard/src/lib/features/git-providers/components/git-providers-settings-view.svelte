<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { GitProvider } from '@snapflow/api-client';
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_GROW = { name: 3, provider: 2 } as const;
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
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	GIT_PROVIDER_ICON,
	GIT_PROVIDER_LABEL,
} from '#lib/features/git-providers/lib/git-provider-types.ts';
import { GitProvidersSettings } from '#lib/features/git-providers/state/git-providers-settings.svelte.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import { pluralize } from '#lib/utils/text.ts';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';

const settings = new GitProvidersSettings();
function dismissNotice(): void {
	settings.dismissNotice();
	void recoverFocus();
}

const column = resourceColumnHelper<GitProvider>();
const columns: ResourceColumnDefs<GitProvider> = [
	column.accessor('name', {
		header: 'Name',
		meta: { grow: COLUMN_GROW.name },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: GIT_PROVIDER_ICON[row.original.type] },
				secondary: row.original.account,
				badge: row.original.sharedWithOrganization ? sharedBadge : undefined,
			}),
	}),
	column.accessor('type', {
		header: 'Provider',
		meta: { grow: COLUMN_GROW.provider, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({
				label: GIT_PROVIDER_LABEL[row.original.type],
				sublabel: new URL(row.original.url).host,
			}),
	}),
	column.accessor('connected', {
		header: 'Status',
		meta: { ...STATUS_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
];
</script>

{#snippet sharedBadge()}
	<Badge size="sm">Shared</Badge>
{/snippet}

{#snippet statusCell({ connected }: GitProvider)}
	<Badge size="sm" variant={connected ? 'success' : 'warning'}>
		{connected ? 'Connected' : 'Not connected'}
	</Badge>
{/snippet}

<ResourceListPage
	title="Git providers"
	info="Accounts Snapflow reads repositories from when it builds your services."
	create={settings.create}
>
	{#if settings.notice}
		<Notice {...settings.notice}>
			{#snippet action()}
				<Chip variant="ghost" size="compact" onclick={dismissNotice}>
					Dismiss
				</Chip>
			{/snippet}
		</Notice>
	{/if}
	<ResourceRecordTable
		resource="git providers"
		query={settings.query}
		{columns}
		records={settings.providers}
		recordName={({ name }) => name}
		rowActions={settings.rowActions}
		footer={pluralize(settings.providers.length, 'provider')}
		empty={{
			icon: GitBranch,
			message: 'No git providers yet',
			description:
				'Connect GitHub, GitLab, Gitea or Bitbucket to deploy private repositories.',
		}}
		create={settings.create}
	/>
</ResourceListPage>

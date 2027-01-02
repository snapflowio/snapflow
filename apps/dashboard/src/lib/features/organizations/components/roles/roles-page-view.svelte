<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const COLUMN_GROW = { role: 2, permissions: 3 } as const;
const TYPE_COLUMN_WIDTH = 112;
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
import RoleDetailsPanel from '#lib/features/organizations/components/roles/role-details-panel.svelte';
import {
	BUILT_IN_ROLES,
	NO_PERMISSIONS_LABEL,
	type RoleRow,
	RolesPage,
} from '#lib/features/organizations/state/roles-page.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import UserCog from '~icons/keyline-icons/user-cog-two-tone';

const page = new RolesPage();

const column = resourceColumnHelper<RoleRow>();
const columns: ResourceColumnDefs<RoleRow> = [
	column.accessor('name', {
		header: 'Role',
		meta: { grow: COLUMN_GROW.role },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: UserCog },
				secondary: row.original.custom?.description,
			}),
	}),
	column.accessor('custom', {
		header: 'Type',
		meta: { width: TYPE_COLUMN_WIDTH },
		cell: ({ getValue }) =>
			resourceTextCell({ label: getValue() ? 'Custom' : 'Built-in' }),
	}),
	column.accessor('scopes', {
		header: 'Permissions',
		meta: { grow: COLUMN_GROW.permissions, visibleFrom: 'md' },
		cell: ({ row }) =>
			resourceTextCell({
				label:
					row.original.scopes.map(({ label }) => label).join(', ') ||
					NO_PERMISSIONS_LABEL,
			}),
	}),
];
</script>

<ResourceListPage
	breadcrumbs={[
		{ label: 'Members', href: resolvePath(Path.MEMBERS) },
		{ label: 'Roles' },
	]}
	info="Custom roles grant a chosen set of permissions on top of the Member role."
	create={page.create}
>
	<ResourceRecordTable
		resource="custom roles"
		query={page.rolesQuery}
		{columns}
		records={page.roles}
		recordName={({ name }) => name}
		rowActions={page.rowActions}
		footer={`${pluralize(page.customRoles.length, 'custom role')}, ${BUILT_IN_ROLES.length} built-in`}
		empty={{ icon: UserCog, message: 'No roles yet' }}
		selectedId={page.panel.openId}
		onOpen={page.panel.open}
	/>
</ResourceListPage>

<RoleDetailsPanel {page} />

<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import {
	NO_PERMISSIONS_LABEL,
	type RolesPage,
} from '#lib/features/organizations/state/roles-page.svelte.ts';
import { sentenceCase } from '#lib/utils/text.ts';

let { page }: { page: RolesPage } = $props();

const role = $derived(page.panel.lastRow);
</script>

{#snippet actions()}
	{#if role}
		<ResourceRowActions
			label={`Actions for ${role.name}`}
			actions={page.rowActions(role)}
		/>
	{/if}
{/snippet}

<ResourceDetailsPanel
	open={page.panel.row !== null}
	title={role?.name ?? 'Role details'}
	{actions}
	onClose={page.panel.close}
	onPrevious={page.panel.previous}
	onNext={page.panel.next}
>
	{#if role}
		<KeyValueList framed={false} label="Role permissions">
			{#each role.scopes as scope (scope.resource)}
				<KeyValueRow
					label={scope.label}
					value={sentenceCase(scope.actions.join(', '))}
				/>
			{:else}
				<KeyValueRow label="Permissions" value={NO_PERMISSIONS_LABEL} />
			{/each}
		</KeyValueList>
	{/if}
</ResourceDetailsPanel>

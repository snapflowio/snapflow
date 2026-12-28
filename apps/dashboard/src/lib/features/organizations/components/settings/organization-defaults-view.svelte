<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	type OrganizationDefaultsValues,
	organizationDefaultsMutationOptions,
	organizationSettingsQueryOptions,
} from '#lib/api/organizations/settings.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import OrganizationDefaultsForm from '#lib/features/organizations/components/settings/organization-defaults-form.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const permission = getOrganizationPermission();
const settingsQuery = createQuery(() => organizationSettingsQueryOptions());
const defaultsMutation = createMutation(() =>
	organizationDefaultsMutationOptions()
);

const canManage = $derived(permission.can({ organization: ['update'] }));

function saveDefaults(
	patch: Partial<OrganizationDefaultsValues>
): Promise<unknown> {
	return defaultsMutation.mutateAsync(patch);
}
</script>

<SettingsPage
	title="Defaults"
	description="Settings that new sandboxes start with."
>
	<QueryView
		query={settingsQuery}
		errorMessage="Couldn't load the organization defaults"
	>
		{#snippet pending()}
			<Skeleton class="h-14" repeat={SKELETON_SECTION_ROWS} fade />
		{/snippet}
		{#snippet children(settings)}
			<OrganizationDefaultsForm
				{canManage}
				{settings}
				saving={defaultsMutation.isPending}
				onSave={saveDefaults}
			/>
		{/snippet}
	</QueryView>
</SettingsPage>

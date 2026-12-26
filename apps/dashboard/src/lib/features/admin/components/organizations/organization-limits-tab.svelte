<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AdminOrganization } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { adminOrganizationLimitsQueryOptions } from '#lib/api/admin/organizations.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import OrganizationLimitsEditor from './organization-limits-editor.svelte';
import OrganizationPageFrame from './organization-page-frame.svelte';

let { organization }: { organization: AdminOrganization } = $props();

const limitsQuery = createQuery(() =>
	adminOrganizationLimitsQueryOptions(organization.id)
);
</script>

{#if limitsQuery.data}
	<OrganizationLimitsEditor
		{organization}
		limits={limitsQuery.data}
		query={limitsQuery}
	/>
{:else}
	<OrganizationPageFrame page={OrganizationPage.Limits} {organization}>
		<QueryFeedbackState
			errorMessage={adminLoadErrorMessage(
				limitsQuery.error,
				'organization limits'
			)}
			loadingMessage="Loading organization limits"
			query={limitsQuery}
		/>
	</OrganizationPageFrame>
{/if}

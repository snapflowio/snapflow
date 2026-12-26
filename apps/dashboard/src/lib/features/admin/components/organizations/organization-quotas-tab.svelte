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
import { adminOrganizationQuotasQueryOptions } from '#lib/api/admin/organizations.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import OrganizationPageFrame from './organization-page-frame.svelte';
import OrganizationQuotaEditor from './organization-quota-editor.svelte';

let { organization }: { organization: AdminOrganization } = $props();

const quotasQuery = createQuery(() =>
	adminOrganizationQuotasQueryOptions(organization.id)
);
const selectedQuota = $derived(quotasQuery.data?.at(0) ?? null);
</script>

{#if quotasQuery.data}
	{#key selectedQuota ? 'set' : 'unset'}
		<OrganizationQuotaEditor
			{organization}
			quota={selectedQuota}
			query={quotasQuery}
		/>
	{/key}
{:else}
	<OrganizationPageFrame page={OrganizationPage.Quotas} {organization}>
		<QueryFeedbackState
			errorMessage={adminLoadErrorMessage(quotasQuery.error, 'quotas')}
			loadingMessage="Loading quotas"
			query={quotasQuery}
		/>
	</OrganizationPageFrame>
{/if}

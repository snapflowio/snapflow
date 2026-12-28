<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminOrganization } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';

interface OrganizationPageFrameProps {
	page: OrganizationPage;
	organization: AdminOrganization;
	actions?: readonly HeaderAction[];
	query?: ViewedQuery;
	children: Snippet;
}
</script>

<script lang="ts">
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import { ORGANIZATION_PAGE_META } from '#lib/features/admin/lib/organization-navigation.ts';

let {
	page,
	organization,
	actions = [],
	query,
	children,
}: OrganizationPageFrameProps = $props();

const meta = $derived(ORGANIZATION_PAGE_META[page]);
</script>

{#snippet pageActions()}
	<HeaderActionCluster size="compact" {actions} />
{/snippet}

<ResourcePageFrame
	label={meta.label}
	description={meta.description}
	name={organization.name}
	actions={pageActions}
>
	{#if query?.isError && query.data !== undefined}
		<RefreshNotice retrying={query.isFetching} onRetry={query.refetch} />
	{/if}
	{@render children()}
</ResourcePageFrame>

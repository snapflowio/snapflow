<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ORGANIZATIONS_ROUTE_ID = '/(app)/(dashboard)/admin/organizations';
const PENDING_LABEL = 'Organization';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { adminOrganizationQueryOptions } from '#lib/api/admin/organizations.ts';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import SectionError from '#lib/components/app/section-error.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import OrganizationLimitsTab from '#lib/features/admin/components/organizations/organization-limits-tab.svelte';
import OrganizationOverviewTab from '#lib/features/admin/components/organizations/organization-overview-tab.svelte';
import OrganizationQuotasTab from '#lib/features/admin/components/organizations/organization-quotas-tab.svelte';
import OrganizationSupportAccessTab from '#lib/features/admin/components/organizations/organization-support-access-tab.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	OrganizationPage,
	organizationDetailSearchSchema,
	organizationPaneGroups,
} from '#lib/features/admin/lib/organization-navigation.ts';
import { adminOrganizationStatus } from '#lib/features/admin/lib/organization-status.ts';
import { AdminOrganizationActions } from '#lib/features/admin/state/admin-organization-actions.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { afterNavigate } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import Building from '~icons/keyline-icons/building-two-tone';

interface OrganizationDetailViewProps {
	organizationId: string;
}

let { organizationId }: OrganizationDetailViewProps = $props();

const search = new SearchParams(organizationDetailSearchSchema);
const organizationQuery = createQuery(() =>
	adminOrganizationQueryOptions(organizationId)
);
const organization = $derived(organizationQuery.data);
const actions = new AdminOrganizationActions();
let listHref = $state<string>(resolve(Path.ADMIN_ORGANIZATIONS));

afterNavigate(({ from }) => {
	if (from?.route.id === ORGANIZATIONS_ROUTE_ID) {
		listHref = `${from.url.pathname}${from.url.search}`;
	}
});

const listCrumb = $derived({ label: 'Organizations', href: listHref });

useSidebarPane(() =>
	organizationQuery.isLoadingError
		? null
		: {
				label: organization?.name ?? PENDING_LABEL,
				back: listCrumb,
				groups: organizationPaneGroups(page.url.pathname, search.current.tab),
			}
);
</script>

<svelte:head>
	{#if !organization}
		<title>{PENDING_LABEL} · Snapflow</title>
	{/if}
</svelte:head>

{#if organization}
	{const badge = $derived(adminOrganizationStatus(organization))}
	<ResourceWorkspace
		breadcrumbs={[
			listCrumb,
			{ label: organization.name, tile: { icon: Building } },
		]}
		title={organization.name}
		query={organizationQuery}
	>
		{#snippet status()}
			<Badge size="sm" variant={badge.variant}>{badge.label}</Badge>
		{/snippet}
		{#snippet trailing()}
			<ResourceRowActions
				label={`${organization.name} actions`}
				actions={actions.rowActions(organization)}
			/>
		{/snippet}
		{#if search.current.tab === OrganizationPage.Limits}
			<OrganizationLimitsTab {organization} />
		{:else if search.current.tab === OrganizationPage.Quotas}
			<OrganizationQuotasTab {organization} />
		{:else if search.current.tab === OrganizationPage.SupportAccess}
			<OrganizationSupportAccessTab {organization} />
		{:else}
			<OrganizationOverviewTab {organization} />
		{/if}
	</ResourceWorkspace>
{:else}
	<ResourceWorkspace breadcrumbs={[listCrumb]} title={PENDING_LABEL}>
		{#if isNotFoundError(organizationQuery.error)}
			<SectionError
				title="Organization not found"
				backHref={listHref}
				backLabel="Back to organizations"
			/>
		{:else}
			<QueryFeedbackState
				errorMessage={adminLoadErrorMessage(
					organizationQuery.error,
					'this organization'
				)}
				loadingMessage="Loading organization"
				query={organizationQuery}
			/>
		{/if}
	</ResourceWorkspace>
{/if}

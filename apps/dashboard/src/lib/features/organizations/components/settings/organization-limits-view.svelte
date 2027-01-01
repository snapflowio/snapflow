<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const READ_ONLY_REASON = 'Needs the Admin or Owner role';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import {
	organizationEgressTierQueryOptions,
	organizationLimitsQueryOptions,
	organizationQuotaTierQueryOptions,
	organizationUsageQueryOptions,
	quotaIncreaseRequestsQueryOptions,
} from '#lib/api/organizations/limits.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import OrganizationEgressSection from '#lib/features/organizations/components/settings/organization-egress-section.svelte';
import OrganizationLimitsSection from '#lib/features/organizations/components/settings/organization-limits-section.svelte';
import OrganizationTierSection from '#lib/features/organizations/components/settings/organization-tier-section.svelte';
import OrganizationUsageRows from '#lib/features/organizations/components/settings/organization-usage-rows.svelte';
import QuotaIncreaseRequestModal from '#lib/features/organizations/components/settings/quota-increase-request-modal.svelte';
import QuotaIncreaseRequestsSection from '#lib/features/organizations/components/settings/quota-increase-requests-section.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Gauge from '~icons/keyline-icons/gauge-two-tone';

const permission = getOrganizationPermission();
const limitsQuery = createQuery(() => organizationLimitsQueryOptions());
const usageQuery = createQuery(() => organizationUsageQueryOptions());
const tierQuery = createQuery(() => organizationQuotaTierQueryOptions());
const requestsQuery = createQuery(() => quotaIncreaseRequestsQueryOptions());
const egressQuery = createQuery(() => organizationEgressTierQueryOptions());

const canRequest = $derived(permission.can({ organization: ['update'] }));
const canAddFunds = $derived(permission.can({ billing: ['manage'] }));
const actions = $derived<HeaderAction[]>([
	{
		id: 'request-limits',
		kind: 'primary',
		label: 'Request higher limits',
		icon: Gauge,
		disabled: !canRequest,
		disabledReason: canRequest ? undefined : READ_ONLY_REASON,
		onSelect: () => void modals.open(QuotaIncreaseRequestModal, {}),
	},
]);
</script>

<SettingsPage
	title="Limits"
	description="What this organization can run at the same time."
	{actions}
>
	<QueryView
		query={tierQuery}
		errorMessage="Couldn't load the quota tier"
		variant="inline"
	>
		{#snippet pending()}
			<Skeleton class="h-32 rounded-2xl" />
		{/snippet}
		{#snippet children(standing)}
			<OrganizationTierSection {standing} {canAddFunds} />
		{/snippet}
	</QueryView>

	<QueryView
		query={usageQuery}
		errorMessage="Couldn't load usage"
		variant="inline"
	>
		{#snippet pending()}
			<Skeleton class="h-14" repeat={SKELETON_SECTION_ROWS} fade />
		{/snippet}
		{#snippet children(usage)}
			<OrganizationUsageRows {usage} />
		{/snippet}
	</QueryView>

	<QueryView
		query={limitsQuery}
		errorMessage="Couldn't load the organization limits"
		variant="inline"
		pending={null}
	>
		{#snippet children(limits)}
			<OrganizationLimitsSection {limits} />
		{/snippet}
	</QueryView>

	<QueryView
		query={egressQuery}
		errorMessage="Couldn't load the egress tier"
		variant="inline"
		pending={null}
	>
		{#snippet children(standing)}
			<OrganizationEgressSection {standing} />
		{/snippet}
	</QueryView>

	<QueryView
		query={requestsQuery}
		errorMessage="Couldn't load limit requests"
		variant="inline"
		pending={null}
	>
		{#snippet children(requests)}
			{#if requests.length > 0}
				<QuotaIncreaseRequestsSection {requests} />
			{/if}
		{/snippet}
	</QueryView>
</SettingsPage>

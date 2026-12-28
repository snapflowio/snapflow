<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const UNTIL_UNSUSPENDED = 'Until unsuspended';
const NO_REASON = 'No reason recorded';
const TILE_COUNT = 2;
const LOCATION_INFO =
	'What the customer declared as billing country and where the IP address of that declaration was. Used for VAT and sanctions screening.';
</script>

<script lang="ts">
import type { AdminOrganization } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { adminOrganizationQuotasQueryOptions } from '#lib/api/admin/organizations.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Money from '#lib/components/ui/money.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import AdminDetailCard from '#lib/features/admin/components/shared/admin-detail-card.svelte';
import AdminDetailRow from '#lib/features/admin/components/shared/admin-detail-row.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	COUNTRY_EVIDENCE,
	countryLabel,
	IP_COUNTRY_UNKNOWN,
	ipCountryLabel,
} from '#lib/features/admin/lib/billing-country.ts';
import { quotaSummary } from '#lib/features/admin/lib/forms/quota-fields.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import { organizationTypeLabel } from '#lib/features/admin/lib/organization-status.ts';
import {
	formatCount,
	formatDateTime,
	formatOptionalDateTime,
} from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import OrganizationPageFrame from './organization-page-frame.svelte';

let { organization }: { organization: AdminOrganization } = $props();

const quotasQuery = createQuery(() =>
	adminOrganizationQuotasQueryOptions(organization.id)
);
const billingCountry = $derived(organization.billingCountry);
</script>

<OrganizationPageFrame page={OrganizationPage.Overview} {organization}>
	{#if organization.suspended}
		<Notice
			tone="error"
			title={`Suspended: ${organization.suspensionReason ?? NO_REASON}`}
		/>
	{/if}
	<StatGroup columns={statColumns(TILE_COUNT)} label="Organization summary">
		<Stat label="Balance">
			<Money microUsd={organization.creditBalanceMicroUsd} />
		</Stat>
		<Stat label="Members" value={formatCount(organization.memberCount)} />
	</StatGroup>
	{#if organization.suspended}
		<AdminDetailCard title="Suspension">
			<AdminDetailRow
				label="Since"
				value={formatOptionalDateTime(
					organization.suspendedAt,
					EMPTY_CELL_PLACEHOLDER
				)}
			/>
			<AdminDetailRow
				label="Ends"
				value={formatOptionalDateTime(
					organization.suspendedUntil,
					UNTIL_UNSUSPENDED
				)}
			/>
			<AdminDetailRow
				label="Cleanup after"
				value={pluralize(
					organization.suspensionCleanupGracePeriodHours,
					'hour'
				)}
			/>
		</AdminDetailCard>
	{/if}
	{#if quotasQuery.data?.length}
		<AdminDetailCard title="Quotas">
			{#each quotasQuery.data as quota (quota.organizationId)}
				<AdminDetailRow label="Marketplace quota" value={quotaSummary(quota)} />
			{/each}
		</AdminDetailCard>
	{:else}
		<SectionCard title="Quotas">
			<QueryView
				errorMessage={adminLoadErrorMessage(quotasQuery.error, 'quotas')}
				loadingMessage="Loading quotas"
				query={quotasQuery}
			>
				<p class="text-(--text-muted) text-sm">No quota set.</p>
			</QueryView>
		</SectionCard>
	{/if}
	<AdminDetailCard title="Billing location" info={LOCATION_INFO}>
		{#if billingCountry}
			{@const evidence = COUNTRY_EVIDENCE[billingCountry.evidence]}
			<AdminDetailRow
				label="Declared country"
				value={countryLabel(billingCountry.declaredCountry)}
			/>
			<AdminDetailRow
				label="IP country"
				value={ipCountryLabel(billingCountry) ?? IP_COUNTRY_UNKNOWN}
			/>
			<AdminDetailRow label="Evidence">
				<span class="flex items-center gap-x-1.5">
					<Badge variant={evidence.variant} size="sm">{evidence.label}</Badge>
					<InfoTooltip content={evidence.info} />
				</span>
			</AdminDetailRow>
			<AdminDetailRow
				label="Declared"
				value={formatDateTime(billingCountry.declaredAt)}
			/>
		{:else}
			<AdminDetailRow label="Declared country" value="Not declared yet" />
		{/if}
	</AdminDetailCard>
	<AdminDetailCard title="Details">
		<AdminDetailRow label="Slug" value={organization.slug} />
		<AdminDetailRow
			label="ID"
			mono
			copy={organization.id}
			copyLabel="Copy organization ID"
		/>
		<AdminDetailRow label="Type" value={organizationTypeLabel(organization)} />
		<AdminDetailRow
			label="Created"
			value={formatDateTime(organization.createdAt)}
		/>
		<AdminDetailRow
			label="Created by"
			mono
			copy={organization.createdBy}
			copyLabel="Copy creator ID"
		/>
		{#if organization.deletedAt}
			<AdminDetailRow
				label="Deleted"
				value={formatDateTime(organization.deletedAt)}
			/>
		{/if}
	</AdminDetailCard>
</OrganizationPageFrame>

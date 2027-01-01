<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const BILL_TO_DESCRIPTION = 'The name and tax ID printed on your receipts.';
const ADDRESS_DESCRIPTION =
	'Where you are billed. Changes apply to new receipts only.';
const MANAGE_REQUIRED = 'Needs billing: manage';
const CUSTOMER_DESCRIPTION =
	'Consumer law and VAT depend on it. Prices for consumers in the EU, EEA, UK and Switzerland include VAT.';
const NO_VAT = 'No VAT is added';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { billingProfileQueryOptions } from '#lib/api/billing/receipts.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	billingProfileLines,
	CUSTOMER_TYPE_LABELS,
	consumptionTaxLabel,
	taxIdLine,
} from '#lib/features/billing/lib/overview/billing-profile.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import BillingDetailsModal from './billing-details-modal.svelte';
import DetailLines from './detail-lines.svelte';
import TaxDetailsHistory from './tax-details-history.svelte';

const permission = getOrganizationPermission();
const canManage = $derived(permission.can({ billing: ['manage'] }));
const profile = createQuery(() => billingProfileQueryOptions());
const details = $derived(profile.data ?? null);
const billToLines = $derived(
	details
		? [details.legalName, taxIdLine(details)].filter(
				(line): line is string => line !== null
			)
		: []
);
const customerLines = $derived(
	details
		? [
				CUSTOMER_TYPE_LABELS[details.customerType],
				details.consumptionTax
					? consumptionTaxLabel(details.consumptionTax)
					: NO_VAT,
			]
		: []
);
const addressLines = $derived(details ? billingProfileLines(details) : []);
const actions = $derived<HeaderAction[]>([
	{
		id: 'edit-billing-details',
		kind: 'primary',
		label: details ? 'Edit details' : 'Add details',
		icon: details ? Pen : Plus,
		visible: profile.data !== undefined,
		disabled: !canManage,
		disabledReason: canManage ? undefined : MANAGE_REQUIRED,
		onSelect: () => {
			void modals.open(BillingDetailsModal, { profile: details });
		},
	},
]);
</script>

<SettingsPage
	title="Billing details"
	description="What is printed on your receipts."
	{actions}
>
	<QueryView query={profile} errorMessage="Couldn't load billing details">
		{#snippet pending()}
			<Skeleton class="h-32 rounded-2xl" />
		{/snippet}
		<SectionCard>
			<SettingsRow label="Customer" description={CUSTOMER_DESCRIPTION}>
				<DetailLines lines={customerLines} />
			</SettingsRow>
			<SettingsRow label="Bill to" description={BILL_TO_DESCRIPTION}>
				<DetailLines lines={billToLines} />
			</SettingsRow>
			<SettingsRow label="Address" description={ADDRESS_DESCRIPTION}>
				<DetailLines lines={addressLines} />
			</SettingsRow>
		</SectionCard>
	</QueryView>
	<TaxDetailsHistory />
</SettingsPage>

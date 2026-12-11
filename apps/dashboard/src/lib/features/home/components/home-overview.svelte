<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const OVERVIEW_TITLE = 'Overview';
const DEPLOY_SUMMARY_LABEL = 'Account summary';
const DEPLOY_USAGE_LABEL = 'Usage breakdown';
const HOST_SUMMARY_LABEL = 'Hosting summary';
const HOST_USAGE_LABEL = 'Machine usage';
</script>

<script lang="ts">
import WidgetRow from '#lib/components/detail/widget-row.svelte';
import { HomeOverview } from '#lib/features/home/state/home-overview.svelte.ts';
import BalanceWidget from './cells/balance-widget.svelte';
import EarningsWidget from './cells/earnings-widget.svelte';
import MachineUtilizationWidget from './cells/machine-utilization-widget.svelte';
import MachinesOnlineWidget from './cells/machines-online-widget.svelte';
import MonthlySpendWidget from './cells/monthly-spend-widget.svelte';
import PayoutWidget from './cells/payout-widget.svelte';
import QuotaUsageWidget from './cells/quota-usage-widget.svelte';
import RunningSandboxesWidget from './cells/running-sandboxes-widget.svelte';
import SpendThisMonthWidget from './cells/spend-this-month-widget.svelte';
import TopSandboxesWidget from './cells/top-sandboxes-widget.svelte';

const overview = new HomeOverview();
const titleId = $props.id();
</script>

<section aria-labelledby={titleId} class="flex min-w-0 flex-col gap-3">
	<h2 id={titleId} class="heading-xxs">{OVERVIEW_TITLE}</h2>
	<div class="flex min-w-0 flex-col gap-y-10">
		{#if overview.hosting}
			<WidgetRow label={HOST_SUMMARY_LABEL}>
				<EarningsWidget allowed={overview.canReadPayouts} />
				<MachinesOnlineWidget allowed={overview.canReadMachines} />
				<PayoutWidget allowed={overview.canReadPayouts} />
			</WidgetRow>
			<WidgetRow label={HOST_USAGE_LABEL}>
				<MachineUtilizationWidget allowed={overview.canReadMachines} />
				<BalanceWidget allowed={overview.canReadBilling} />
				<RunningSandboxesWidget />
			</WidgetRow>
		{:else}
			<WidgetRow label={DEPLOY_SUMMARY_LABEL}>
				<BalanceWidget allowed={overview.canReadBilling} />
				<RunningSandboxesWidget />
				<SpendThisMonthWidget allowed={overview.canReadBilling} />
			</WidgetRow>
			<WidgetRow label={DEPLOY_USAGE_LABEL}>
				<TopSandboxesWidget allowed={overview.canReadBilling} />
				<QuotaUsageWidget />
				<MonthlySpendWidget allowed={overview.canReadBilling} />
			</WidgetRow>
		{/if}
	</div>
</section>

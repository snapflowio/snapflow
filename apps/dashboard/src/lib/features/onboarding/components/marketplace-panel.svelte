<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import FundingSetupChecklist from '#lib/features/billing/components/funding-setup-checklist.svelte';
import { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const permission = getOrganizationPermission();
const funding = new BillingFunding(() =>
	permission.can({ billing: ['manage'] })
);
const dialogs = new BillingDialogs(funding);
</script>

<div class="flex flex-col gap-y-4">
	<p class="text-(--text-muted) text-sm">
		Services and sandboxes are paid by the second from your balance, in USDC.
		You only pay while they run.
	</p>
	{#if funding.steps}
		<FundingSetupChecklist
			steps={funding.steps}
			canManage={funding.canManage}
			signReason={funding.signReason}
			onAction={dialogs.show}
		/>
	{/if}
</div>

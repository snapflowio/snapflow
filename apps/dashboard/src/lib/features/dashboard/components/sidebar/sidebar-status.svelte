<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { escrowAccountQueryOptions } from '#lib/api/settlement/escrow.ts';
import { SIDEBAR_BALANCE_REFRESH_MS } from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { hasMicroUsd } from '#lib/utils/usd.ts';
import SidebarBalance from './sidebar-balance.svelte';
import SidebarSetup from './sidebar-setup.svelte';

const attention = getAttention();
const permission = getOrganizationPermission();
const account = createQuery(() => ({
	...escrowAccountQueryOptions(),
	refetchInterval: SIDEBAR_BALANCE_REFRESH_MS,
	enabled: permission.can({ billing: ['read'] }),
}));

const steps = $derived(attention.setupSteps);
const settingUp = $derived(steps.some((step) => !step.done));
const available = $derived(account.data?.availableMicroUsd);
const showsBalance = $derived(
	available !== undefined &&
		(hasMicroUsd(available) || !(settingUp || attention.hosting))
);
</script>

{#if attention.setupSettled && (settingUp || showsBalance)}
	<div class="flex shrink-0 flex-col gap-0.5 px-3 pt-2">
		{#if settingUp}
			<SidebarSetup {steps} />
		{/if}
		{#if available !== undefined && showsBalance}
			<SidebarBalance
				availableMicroUsd={available}
				canAddFunds={permission.can({ billing: ['manage'] })}
			/>
		{/if}
	</div>
{/if}

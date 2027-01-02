<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LABEL = 'Balance';
</script>

<script lang="ts">
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import Money from '#lib/components/ui/money.svelte';
import { fundingDialogHref } from '#lib/features/billing/lib/funding/funding-dialog-link.ts';
import {
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_LABEL_CLASS,
	SIDEBAR_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import { cn } from '#lib/utils/utils.ts';
import Wallet from '~icons/keyline-icons/wallet-two-tone';
import SidebarTooltip from './sidebar-tooltip.svelte';

interface SidebarBalanceProps {
	availableMicroUsd: string;
	canAddFunds: boolean;
}

let { availableMicroUsd, canAddFunds }: SidebarBalanceProps = $props();
</script>

<div class="relative">
	<SidebarTooltip label={`${LABEL}: ${formatUsd(availableMicroUsd)}`}>
		{#snippet child({ props })}
			<a
				{...props}
				href={resolvePath(Path.BILLING)}
				class={cn(SIDEBAR_ROW_CLASS, SIDEBAR_IDLE_CLASS)}
			>
				<Wallet aria-hidden="true" class={SIDEBAR_ICON_CLASS} />
				<span class={cn(SIDEBAR_LABEL_CLASS, 'text-(--text-primary)')}>
					<span class="sr-only">{LABEL}</span>
					<Money microUsd={availableMicroUsd} tooltip={false} />
				</span>
			</a>
		{/snippet}
	</SidebarTooltip>
	{#if canAddFunds}
		<a
			href={fundingDialogHref(FundingDialog.Deposit)}
			class="absolute inset-y-1 right-1 flex items-center rounded-md bg-(--control) px-2 raised-control font-medium text-(--text-primary) text-xs outline-none transition-colors duration-(--motion-quick) focus-visible:focus-ring-inset in-data-[collapsible=icon]:hidden hover-hover:bg-(--control-hover)"
		>
			Add funds
		</a>
	{/if}
</div>

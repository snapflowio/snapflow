<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const HERO_TWEEN_MILLISECONDS = 600;
const NOTHING_RUNNING = 'Nothing running';
</script>

<script lang="ts">
import type { EscrowAccount } from '@snapflow/api-client';
import { prefersReducedMotion, Tween } from 'svelte/motion';
import { getPublicConfig } from '#lib/api/public-config.ts';
import Stat from '#lib/components/stat/stat.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import { availableBreakdown } from '#lib/features/billing/lib/escrow/escrow-balance.ts';
import type { FundingReturn } from '#lib/features/billing/lib/funding/funding-return.ts';
import { formatRunway } from '#lib/features/billing/lib/overview/billing-overview.ts';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd, hasMicroUsd } from '#lib/utils/usd.ts';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import AskBillingManager from '../ask-billing-manager.svelte';

interface BalanceStatProps {
	account: EscrowAccount;
	canManage: boolean;
	fundingReturn: FundingReturn | null;
	hasPendingDeposits: boolean;
	onAddFunds: () => void;
	onWithdraw: () => void;
}

let {
	account,
	canManage,
	fundingReturn,
	hasPendingDeposits,
	onAddFunds,
	onWithdraw,
}: BalanceStatProps = $props();

const { chainId } = getPublicConfig().settlement;
const networkName = settlementChain(chainId).name;
const available = Tween.of(() => Number(account.availableMicroUsd), {
	duration: () => (prefersReducedMotion.current ? 0 : HERO_TWEEN_MILLISECONDS),
});

const shown = $derived(BigInt(Math.round(available.current)));
const burn = $derived(BigInt(account.burnMicroUsdPerHour));
const runway = $derived(formatRunway(account.runwaySeconds));
const runwayLine = $derived.by(() => {
	if (fundingReturn) {
		return `Rentals start again at ${formatUsd(fundingReturn.requiredMicroUsd.toString())}`;
	}
	return burn > 0n && runway
		? `${runway} left at ${formatHourlyPrice(account.burnMicroUsdPerHour)}`
		: NOTHING_RUNNING;
});
const moving = $derived(account.autoSweep.movingMicroUsd);
const empty = $derived(
	!hasMicroUsd(account.availableMicroUsd) &&
		!hasPendingDeposits &&
		!hasMicroUsd(moving)
);
const withdrawingLine = $derived.by(() => {
	if (!hasMicroUsd(account.pendingMicroUsd)) return null;
	const amount = formatUsd(account.pendingMicroUsd);
	if (account.suspension)
		return `${amount} withdrawing, paused while suspended`;
	const remaining = account.withdrawalUnlocksInSeconds;
	if (remaining === 0) return `${amount} withdrawing, ready to complete`;
	return remaining === null
		? `${amount} withdrawing`
		: `${amount} withdrawing, unlocks in ${formatDuration(remaining, DurationStyle.Long)}`;
});
</script>

<Stat
	size="lg"
	label="Available balance"
	info={availableBreakdown(account)}
	unit="USDC"
>
	{#snippet actions()}
		{#if canManage}
			<Chip variant="primary" size="compact" onclick={onAddFunds}
				>Add funds</Chip
			>
		{:else}
			<AskBillingManager />
		{/if}
	{/snippet}
	<Money microUsd={shown} />
	{#snippet footer()}
		{#if hasMicroUsd(account.creditMicroUsd)}
			<p class="tabular-nums">
				{`${formatUsd(account.creditMicroUsd)} credit, used first`}
			</p>
		{/if}
		{#if hasMicroUsd(account.owedMicroUsd)}
			<p class="tabular-nums">
				{`${formatUsd(account.owedMicroUsd)} owed for storage`}
			</p>
		{/if}
		{#if withdrawingLine}
			<p class="tabular-nums">{withdrawingLine}</p>
		{/if}
		{#if hasMicroUsd(moving)}
			<p class="tabular-nums">{`${formatUsd(moving)} moving to balance`}</p>
		{/if}
		{#if account.suspension}
			<p class="tabular-nums">
				{`${formatUsd(account.freeMicroUsd)} held while suspended`}
			</p>
		{:else if empty && !fundingReturn && account.teamWalletAddress}
			<p>{`Send USDC on ${networkName} to your team wallet`}</p>
		{:else}
			<p class="tabular-nums">{runwayLine}</p>
		{/if}
		{#if canManage}
			<Chip
				variant="ghost"
				size="compact"
				leftIcon={ArrowUpRight}
				class={WELL_FOOTER_LINK_CLASS}
				onclick={onWithdraw}
			>
				Withdraw
			</Chip>
		{/if}
	{/snippet}
</Stat>
